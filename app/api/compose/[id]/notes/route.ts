import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { roomGuard } from "@/lib/writers/route-helpers";
import { checkPosition } from "@/lib/compose/core";

const UUID = /^[0-9a-f-]{36}$/i;

// POST /api/compose/:id/notes { bar, beat, body, partId? } : a note pinned to an exact bar and beat.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!rateLimit(`compose-note:${g.user.id}`, 60, 10 * 60 * 1000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const admin = createAdminClient();
  const { data: t } = await admin.from("compose_tracks").select("meter").eq("song_id", id).maybeSingle();
  if (!t) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const bad = checkPosition(b.bar, b.beat, Number(t.meter) || 4);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const body = String(b.body ?? "").trim().slice(0, 2000);
  if (!body) return NextResponse.json({ error: "Write something first." }, { status: 400 });
  let partId: string | null = null;
  if (b.partId) {
    if (!UUID.test(String(b.partId))) return NextResponse.json({ error: "Choose a part from this track." }, { status: 400 });
    const { data: p } = await admin.from("compose_parts").select("id").eq("id", b.partId).eq("song_id", id).maybeSingle();
    if (!p) return NextResponse.json({ error: "Choose a part from this track." }, { status: 400 });
    partId = p.id as string;
  }
  const { error } = await admin.from("writer_song_notes").insert({ song_id: id, author_id: g.user.id, kind: "note", body, bar: b.bar, beat: b.beat, part_id: partId });
  if (error) return NextResponse.json({ error: "Couldn't save the note." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
