import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { roomGuard } from "@/lib/writers/route-helpers";
import { activity } from "@/lib/writers/server";
import { isComposeTrack, trackDetail } from "@/lib/compose/server";
import { cleanWanted, isMeter, partShort } from "@/lib/compose/core";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// GET /api/compose/:id : the track's parts (private listening links), part history and notes on bars. Members only.
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  const d = await trackDetail(id);
  if (!d) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ...d, bpm: Number(g.a.song.bpm) || null, key: (g.a.song.song_key as string) ?? null, genre: (g.a.song.genre as string) ?? null }, { headers: { "cache-control": "no-store" } });
}

// PATCH /api/compose/:id { partsWanted?, meter?, bpm? } : any member can change the track's settings.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!(await isComposeTrack(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`compose-edit:${g.user.id}`, 60, 10 * 60 * 1000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const t: Record<string, unknown> = {};
  if (b.partsWanted !== undefined) t.parts_wanted = cleanWanted(b.partsWanted);
  if (b.meter !== undefined) {
    if (!isMeter(Number(b.meter))) return NextResponse.json({ error: "Choose beats per bar (for example 4 for 4/4)." }, { status: 400 });
    t.meter = Number(b.meter);
  }
  if (b.bpm !== undefined) {
    const bpm = Number(b.bpm);
    if (!(Number.isInteger(bpm) && bpm >= 30 && bpm <= 300)) return NextResponse.json({ error: "Tempo should be between 30 and 300 BPM." }, { status: 400 });
    const { error } = await admin.from("writer_songs").update({ bpm, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  }
  if (Object.keys(t).length) {
    const { error } = await admin.from("compose_tracks").update(t).eq("song_id", id);
    if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  }
  if (t.parts_wanted) await activity(id, g.user.id, (t.parts_wanted as string[]).length ? `is looking for: ${(t.parts_wanted as string[]).map(partShort).join(", ")}` : "marked the track as complete");
  return NextResponse.json({ ok: true, partsWanted: t.parts_wanted });
}
