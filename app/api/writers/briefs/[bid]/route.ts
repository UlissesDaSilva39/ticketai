import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { blockBetween } from "@/lib/privacy/blocks";
import { getEntitlements } from "@/lib/entitlements/server";
import { loadBrief, pitchableSongs } from "@/lib/writers/brief-server";
import { DEMO_BUCKET, people, writers } from "@/lib/writers/server";

export const dynamic = "force-dynamic";

async function me() { const s = await createServerSupabase(); const { data: { user } } = await s.auth.getUser(); return user; }

// GET /api/writers/briefs/:bid : the brief. The poster also sees every pitch (with a short-lived
// link to the pitched recording); a writer sees their own pitches and the songs they can pitch.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ bid: string }> }) {
  const { bid } = await params;
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await loadBrief(bid);
  if (!b) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const isPoster = b.poster_id === user.id;
  if (!isPoster && await blockBetween(user.id, b.poster_id as string)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const poster = (await people([b.poster_id as string])).get(b.poster_id as string) ?? null;
  const brief = { id: b.id, title: b.title, company: b.company, description: b.description, useType: b.use_type, budgetMin: b.budget_min_pence, budgetMax: b.budget_max_pence, genres: b.genres, deadline: b.deadline, status: b.status, createdAt: b.created_at, poster, termsVersion: b.terms_version };

  if (isPoster) {
    const { data: pitches } = await admin.from("writer_brief_pitches").select("*").eq("brief_id", bid).order("created_at", { ascending: false });
    const rows = pitches ?? [];
    const songIds = [...new Set(rows.map((p) => p.song_id as string))];
    const [{ data: songs }, { data: demos }, { data: listings }] = await Promise.all([
      songIds.length ? admin.from("writer_songs").select("id, title, genre, owner_id").in("id", songIds) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      rows.some((p) => p.demo_id) ? admin.from("writer_song_demos").select("id, file_path").in("id", rows.map((p) => p.demo_id).filter(Boolean)) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      songIds.length ? admin.from("writer_song_listings").select("song_id, listing_id").in("song_id", songIds) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);
    const signed = (demos ?? []).length ? (await admin.storage.from(DEMO_BUCKET).createSignedUrls((demos ?? []).map((d) => d.file_path as string), 3600)).data ?? [] : [];
    const urlOf = (demoId: unknown) => { const i = (demos ?? []).findIndex((d) => d.id === demoId); return i >= 0 ? signed[i]?.signedUrl ?? null : null; };
    const writerNames = new Map<string, string[]>();
    for (const s of songs ?? []) { const { activeIds } = await writers(s.id as string, s.owner_id as string); const ppl = await people(activeIds); writerNames.set(s.id as string, activeIds.map((x) => ppl.get(x)?.name ?? "Writer")); }
    const pitchers = await people(rows.map((p) => p.pitcher_id as string));
    return NextResponse.json({ isPoster, brief, pitches: rows.map((p) => {
      const s = (songs ?? []).find((x) => x.id === p.song_id);
      return { id: p.id, status: p.status, message: p.message, createdAt: p.created_at, song: { title: s?.title ?? "Song", genre: s?.genre ?? null, writers: writerNames.get(p.song_id as string) ?? [] }, pitcher: pitchers.get(p.pitcher_id as string) ?? null, audio: urlOf(p.demo_id), listingId: ((listings ?? []).find((l) => l.song_id === p.song_id)?.listing_id as string) ?? null };
    }) }, { headers: { "cache-control": "no-store" } });
  }

  const [{ data: myPitches }, songs, ent] = await Promise.all([
    admin.from("writer_brief_pitches").select("id, song_id, status, created_at").eq("brief_id", bid).eq("pitcher_id", user.id),
    pitchableSongs(user.id),
    getEntitlements(user.id),
  ]);
  return NextResponse.json({ isPoster, brief, canPitch: !!ent.features.writer_brief_pitch, songs, myPitches: (myPitches ?? []).map((p) => ({ id: p.id, songId: p.song_id, status: p.status, title: songs.find((s) => s.id === p.song_id)?.title ?? "Song" })) }, { headers: { "cache-control": "no-store" } });
}

// PATCH /api/writers/briefs/:bid { status: "closed" | "open" } : poster closes or reopens the brief.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ bid: string }> }) {
  const { bid } = await params;
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await loadBrief(bid);
  if (!b || b.poster_id !== user.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const status = (await req.json().catch(() => ({}))).status;
  if (status !== "closed" && status !== "open") return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
  await createAdminClient().from("writer_briefs").update({ status }).eq("id", bid);
  return NextResponse.json({ ok: true });
}
