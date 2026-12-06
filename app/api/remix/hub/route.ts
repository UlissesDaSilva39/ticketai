import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { people } from "@/lib/writers/server";
import { TRACK_COLS, signed, toCards, trackCounts } from "@/lib/remix/server";
import { signedIn } from "@/lib/remix/route-helpers";

export const dynamic = "force-dynamic";

// GET /api/remix/hub : my remix tracks (with earnings and remixes waiting), and the latest official remixes.
export async function GET() {
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  const admin = createAdminClient();
  const [mineRes, officialRes, hidden] = await Promise.all([
    admin.from("remix_tracks").select(TRACK_COLS).eq("owner_id", u.id).order("created_at", { ascending: false }).limit(20),
    admin.from("remix_submissions").select("id, track_id, remixer_id, title, genre, bpm, file_path, listing_id, decided_at").eq("status", "approved").order("decided_at", { ascending: false }).limit(12),
    hiddenUserIds(u.id),
  ]);
  if (mineRes.error) return NextResponse.json({ ready: false, mine: [], official: [] });
  const mineRows = mineRes.data ?? [];
  const [cards, counts] = await Promise.all([toCards(mineRows), trackCounts(mineRows.map((r) => r.id as string))]);
  const mine = cards.map((c) => ({ ...c, earnedPence: counts.earned.get(c.id) ?? 0, waiting: counts.pending.get(c.id) ?? 0 }));

  const subs = (officialRes.data ?? []).filter((s) => !hidden.includes(s.remixer_id as string));
  const trackIds = [...new Set(subs.map((s) => s.track_id as string))];
  const tracks = trackIds.length ? ((await admin.from("remix_tracks").select("id, owner_id, title, artist_name, cover_url").in("id", trackIds)).data ?? []) : [];
  const ppl = await people(subs.map((s) => s.remixer_id as string));
  const official = (await Promise.all(subs.map(async (s) => {
    const t = tracks.find((x) => x.id === s.track_id);
    if (!t || hidden.includes(t.owner_id as string)) return null;
    return {
      id: s.id as string, title: s.title as string, trackId: t.id as string, trackTitle: t.title as string, artistName: t.artist_name as string,
      remixer: ppl.get(s.remixer_id as string)?.name ?? "Remixer", genre: (s.genre as string) ?? null, listingId: (s.listing_id as string) ?? null,
      coverUrl: (t.cover_url as string) ?? null, playUrl: await signed(s.file_path as string),
    };
  }))).filter(Boolean).slice(0, 6);
  return NextResponse.json({ ready: true, mine, official });
}
