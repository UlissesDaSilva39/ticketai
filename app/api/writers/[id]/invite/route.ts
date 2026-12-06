import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { blockBetween, UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { isWriterRole, MAX_MEMBERS, roleName } from "@/lib/writers/core";
import { activity, people } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";

// POST /api/writers/:id/invite { userId, role } : invite a co-writer (any writer in the room can invite).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!rateLimit(`writers-invite:${g.user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many invites. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const userId = String(b.userId ?? "");
  const role = isWriterRole(b.role) ? b.role : "composer";
  if (!UUID.test(userId) || userId === g.user.id || userId === g.a.song.owner_id) return NextResponse.json({ error: "Pick someone to invite." }, { status: 400 });
  if (await blockBetween(g.user.id, userId)) return NextResponse.json({ error: "You can't invite this member." }, { status: 403 });
  const admin = createAdminClient();
  const { data: rows } = await admin.from("writer_song_members").select("user_id, status").eq("song_id", id);
  const existing = (rows ?? []).find((r) => r.user_id === userId);
  if (existing && (existing.status === "active" || existing.status === "invited")) return NextResponse.json({ error: "They're already in this song." }, { status: 409 });
  if ((rows ?? []).filter((r) => r.status === "active" || r.status === "invited").length + 1 >= MAX_MEMBERS) return NextResponse.json({ error: `A song can have up to ${MAX_MEMBERS} writers.` }, { status: 400 });
  const { data: target } = await admin.from("profiles").select("id").eq("id", userId).maybeSingle();
  if (!target) return NextResponse.json({ error: "Member not found." }, { status: 404 });
  const { error } = await admin.from("writer_song_members").upsert({ song_id: id, user_id: userId, role, status: "invited", invited_by: g.user.id, created_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: "Couldn't send the invite." }, { status: 500 });
  const ppl = await people([g.user.id, userId]);
  await activity(id, g.user.id, `invited ${ppl.get(userId)?.name ?? "a writer"} as ${roleName(role).toLowerCase()}`);
  await notifyServer({ userId, type: "writers", title: `${ppl.get(g.user.id)?.name ?? "Someone"} invited you to co-write “${g.a.song.title}”`, body: `As ${roleName(role).toLowerCase()} · GRID Writers Room`, href: `/writers/${id}` }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
