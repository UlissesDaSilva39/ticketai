import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { blockBetween, UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { isWriterRole, MAX_MEMBERS, roleName } from "@/lib/writers/core";
import { activity, people } from "@/lib/writers/server";
import { roomGuard } from "@/lib/writers/route-helpers";
import { currentSheet } from "@/lib/writers/server";
import { inviteShares, pctText, type ShareLite } from "@/lib/writers/room-core";
import { promisesFor } from "@/lib/compose/library-server";
import { brokenPromises, pctLabel } from "@/lib/compose/library-core";

// POST /api/writers/:id/invite { userId, role, pct? } : invite a co-writer (any writer in the room can invite).
// With pct, the invite carries a proposed split (taken from the inviter's share); accepting it signs it.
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
  // Optional proposed split: the new writer's share comes out of the inviter's own share.
  let proposalId: string | null = null;
  let offered: number | null = null;
  if (b.pct !== undefined && b.pct !== null && b.pct !== "") {
    offered = Number(b.pct);
    const cur = await currentSheet(id);
    let base: ShareLite[];
    if (cur) base = cur.shares.map((s) => ({ userId: s.user_id as string, role: (isWriterRole(s.role) ? s.role : "other") as ShareLite["role"], pct: Number(s.share_pct) }));
    else if ((rows ?? []).every((r) => r.status !== "active") && g.user.id === g.a.song.owner_id) base = [{ userId: g.user.id, role: "composer", pct: 100 }];
    else return NextResponse.json({ error: "Agree a split sheet first, then you can invite with a %. Or invite without a %." }, { status: 400 });
    const r = inviteShares(base, g.user.id, userId, role, offered);
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
    const broken = brokenPromises(r.shares, await promisesFor(id).catch(() => []));
    if (broken.length) return NextResponse.json({ error: `That would cut a share agreed when a part was added (at least ${pctLabel(broken[0].pct)}).` }, { status: 400 });
    const { data: prop, error: pErr } = await admin.from("writer_split_proposals").insert({ song_id: id, created_by: g.user.id, kind: "invite", status: "open", shares: r.shares, base_version: (cur?.sheet.version as number) ?? 0 }).select("id").single();
    if (pErr || !prop) return NextResponse.json({ error: "Couldn't save the proposed split." }, { status: 500 });
    proposalId = prop.id as string;
  }
  const { error } = await admin.from("writer_song_members").upsert({ song_id: id, user_id: userId, role, status: "invited", invited_by: g.user.id, created_at: new Date().toISOString(), ...(proposalId ? { proposal_id: proposalId } : {}) });
  // Clear anything left from an earlier invite (best effort: these columns arrive with the room-container SQL).
  if (!error) await admin.from("writer_song_members").update({ ...(proposalId ? {} : { proposal_id: null }), accepted_name: null, accepted_at: null, counter_pct: null, counter_note: null, counter_name: null, counter_at: null }).eq("song_id", id).eq("user_id", userId).then(() => undefined, () => undefined);
  if (error) return NextResponse.json({ error: "Couldn't send the invite." }, { status: 500 });
  const ppl = await people([g.user.id, userId]);
  await activity(id, g.user.id, `invited ${ppl.get(userId)?.name ?? "a writer"} as ${roleName(role).toLowerCase()}${offered ? ` at ${pctText(offered)}` : ""}`);
  await notifyServer({ userId, type: "writers", title: `${ppl.get(g.user.id)?.name ?? "Someone"} invited you to co-write “${g.a.song.title}”`, body: `As ${roleName(role).toLowerCase()}${offered ? `, for ${pctText(offered)} of the song` : ""} · GRID Writers Room`, href: `/writers/${id}` }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
