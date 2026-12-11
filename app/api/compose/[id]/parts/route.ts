import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { roomGuard } from "@/lib/writers/route-helpers";
import { activity } from "@/lib/writers/server";
import { isComposeTrack } from "@/lib/compose/server";
import { cleanPartDetails, isPartType, MAX_PARTS, partLabel } from "@/lib/compose/core";

const UUID = /^[0-9a-f-]{36}$/i;

// POST /api/compose/:id/parts { part, title, path, replacesId? } : add a part, or a new version of one.
// The file must already be this member's upload for this track (via /api/writers/:id/demo-url: audio only, up to 50 MB, private).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await roomGuard(id);
  if (g instanceof NextResponse) return g;
  if (!(await isComposeTrack(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`compose-part:${g.user.id}`, 40, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (!isPartType(b.part)) return NextResponse.json({ error: "Choose what this part is (melody, chords, bass…)." }, { status: 400 });
  const path = String(b.path ?? "");
  if (!new RegExp(`^${id}/${g.user.id}/[0-9a-f-]{36}\\.(mp3|wav|m4a|aac|ogg|flac)$`).test(path)) return NextResponse.json({ error: "Upload the file first." }, { status: 400 });
  const det = cleanPartDetails(b);
  if (!det.ok) return NextResponse.json({ error: det.error }, { status: 400 });
  const title = String(b.title ?? "").trim().replace(/\s+/g, " ").slice(0, 120) || partLabel(b.part);
  const admin = createAdminClient();

  let version = 1;
  let replacesId: string | null = null;
  if (b.replacesId !== undefined && b.replacesId !== null) {
    if (!UUID.test(String(b.replacesId))) return NextResponse.json({ error: "Choose the part to replace." }, { status: 400 });
    const { data: prev } = await admin.from("compose_parts").select("id, version, is_current, removed").eq("id", b.replacesId).eq("song_id", id).maybeSingle();
    if (!prev || !prev.is_current || prev.removed) return NextResponse.json({ error: "That part has already been replaced or removed." }, { status: 409 });
    version = Math.min(999, (Number(prev.version) || 1) + 1);
    replacesId = prev.id as string;
  } else {
    const { count } = await admin.from("compose_parts").select("id", { count: "exact", head: true }).eq("song_id", id).eq("is_current", true).eq("removed", false);
    if ((count ?? 0) >= MAX_PARTS) return NextResponse.json({ error: `A track can have up to ${MAX_PARTS} parts. Replace or remove one first.` }, { status: 400 });
  }

  const base = { song_id: id, uploader_id: g.user.id, part: b.part, title, file_path: path, version, replaces_id: replacesId, is_current: true, removed: false };
  const d = det.value;
  let { data: row, error } = await admin.from("compose_parts").insert({ ...base, bpm: d.bpm, meter: d.meter, song_key: d.key, genre: d.genre, role: d.role }).select("id").single();
  // Until the part-details SQL is run, save the part without them (uploads never break).
  if (error && ["42703", "PGRST204"].includes(error.code ?? "")) ({ data: row, error } = await admin.from("compose_parts").insert(base).select("id").single());
  if (error || !row) return NextResponse.json({ error: "Couldn't save the part." }, { status: 500 });
  // The old version stays in the history; only one version is current. (Conditional, so two people replacing at once can't both win.)
  if (replacesId) {
    const { data: done } = await admin.from("compose_parts").update({ is_current: false }).eq("id", replacesId).eq("is_current", true).select("id");
    if (!done?.length) {
      await admin.from("compose_parts").delete().eq("id", row.id);
      return NextResponse.json({ error: "Someone else just replaced that part. Refresh and try again." }, { status: 409 });
    }
  }
  // A full mix can be sold on GRID Licensing from the License tab (it reads the room's recordings).
  if (b.part === "full_mix") await admin.from("writer_song_demos").insert({ song_id: id, uploader_id: g.user.id, title: `${title}${version > 1 ? ` (v${version})` : ""}`, file_path: path });
  await activity(id, g.user.id, replacesId ? `replaced ${partLabel(b.part).toLowerCase()} (v${version})` : `added ${partLabel(b.part).toLowerCase()}: ${title}`);
  await admin.from("writer_songs").update({ updated_at: new Date().toISOString() }).eq("id", id);
  return NextResponse.json({ ok: true, id: row.id, version });
}
