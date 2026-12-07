import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID, hiddenUserIds } from "@/lib/privacy/blocks";
import { people } from "@/lib/writers/server";
import { contestCards, loadContest } from "@/lib/remix/contests";
import { MAX_ENTRIES } from "@/lib/remix/contest-core";
import { hasStems, loadTrack, signed } from "@/lib/remix/server";
import { signedIn } from "@/lib/remix/route-helpers";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;

// GET /api/remix/contests/:cid : the contest page (entries with votes; the host also sees how to judge).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(cid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const c = await loadContest(cid);
  const isHost = c?.host_id === u.id;
  const hidden = await hiddenUserIds(u.id);
  if (!c || (!isHost && (c.status === "pending_payment" || c.status === "cancelled")) || hidden.includes(c.host_id as string)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const [[card], t, subsRes, votesRes, resultsRes] = await Promise.all([
    contestCards([c]),
    loadTrack(c.track_id as string),
    admin.from("remix_submissions").select("id, remixer_id, title, genre, bpm, file_path, status, listing_id, created_at").eq("contest_id", cid).order("created_at", { ascending: true }),
    admin.from("remix_contest_votes").select("submission_id, voter_id").eq("contest_id", cid),
    admin.from("remix_contest_results").select("submission_id, place, prize_pence, votes").eq("contest_id", cid),
  ]);
  const subs = ((subsRes.data ?? []) as Row[]).filter((s) => !hidden.includes(s.remixer_id as string));
  const votes = (votesRes.data ?? []) as Row[];
  const results = (resultsRes.data ?? []) as Row[];
  const ppl = await people(subs.map((s) => s.remixer_id as string));
  const entries = (await Promise.all(subs.map(async (s) => ({
    id: s.id as string, title: s.title as string, genre: (s.genre as string) ?? null, bpm: (s.bpm as number) ?? null,
    remixer: ppl.get(s.remixer_id as string) ?? null, mine: s.remixer_id === u.id,
    votes: votes.filter((v) => v.submission_id === s.id).length, voted: votes.some((v) => v.submission_id === s.id && v.voter_id === u.id),
    places: results.filter((r) => r.submission_id === s.id).map((r) => r.place as string),
    listingId: (s.listing_id as string) ?? null, status: s.status as string,
    playUrl: await signed(s.file_path as string),
  })))).sort((a, b) => b.votes - a.votes || a.title.localeCompare(b.title));
  const bought = isHost || (await hasStems(c.track_id as string, u.id));
  const mine = entries.filter((e) => e.mine && e.status === "pending").length;
  return NextResponse.json({
    contest: card, isHost, bought, canEnter: !isHost && bought && card.phase === "open" && mine < MAX_ENTRIES, myEntries: mine, maxEntries: MAX_ENTRIES,
    track: t ? { id: t.id, status: t.status, stemsPricePence: Number(t.stems_price_pence) || 0 } : null,
    entries,
  });
}
