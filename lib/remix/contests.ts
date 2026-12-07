// Server-only: GRID Remix contests.
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { people, type Person } from "@/lib/writers/server";
import { gbpWhole } from "./terms";
import { phaseOf, timeLeftText, type Phase } from "./contest-core";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

export const CONTEST_COLS = "id, track_id, host_id, title, brief, prize_pence, fee_pence, runners_up, fan_vote, featured, closes_at, status, paid_at, announced_at, created_at";

export type ContestCard = {
  id: string; title: string; brief: string; prizePence: number; runnersUp: number; fanVote: boolean; featured: boolean;
  closesAt: string; phase: Phase; timeLeft: string; entries: number; votes: number;
  host: Person | null; track: { id: string; title: string; artistName: string; stemsPricePence: number; artistPct: number; coverUrl: string | null } | null;
  winner: { title: string; remixer: string; prizePence: number } | null;
};

export async function contestCards(rows: Row[]): Promise<ContestCard[]> {
  if (!rows.length) return [];
  const admin = createAdminClient();
  const ids = rows.map((r) => r.id as string);
  const trackIds = [...new Set(rows.map((r) => r.track_id as string))];
  const [tracks, entries, votes, results, ppl] = await Promise.all([
    quiet(admin.from("remix_tracks").select("id, title, artist_name, stems_price_pence, artist_pct, cover_url").in("id", trackIds)),
    quiet(admin.from("remix_submissions").select("id, contest_id, title, remixer_id").in("contest_id", ids)),
    quiet(admin.from("remix_contest_votes").select("contest_id").in("contest_id", ids)),
    quiet(admin.from("remix_contest_results").select("contest_id, submission_id, remixer_id, prize_pence").in("contest_id", ids).eq("place", "winner")),
    people(rows.map((r) => r.host_id as string)),
  ]);
  const winners = await people(results.map((r) => r.remixer_id as string));
  const now = Date.now();
  return rows.map((r) => {
    const t = tracks.find((x) => x.id === r.track_id);
    const w = results.find((x) => x.contest_id === r.id);
    const ws = w ? entries.find((e) => e.id === w.submission_id) : null;
    return {
      id: r.id as string, title: r.title as string, brief: r.brief as string, prizePence: Number(r.prize_pence) || 0, runnersUp: Number(r.runners_up) || 0,
      fanVote: !!r.fan_vote, featured: !!r.featured, closesAt: r.closes_at as string,
      phase: phaseOf(r as { status: string; closes_at: string }, now), timeLeft: timeLeftText(r.closes_at as string, now),
      entries: entries.filter((e) => e.contest_id === r.id).length, votes: votes.filter((v) => v.contest_id === r.id).length,
      host: ppl.get(r.host_id as string) ?? null,
      track: t ? { id: t.id as string, title: t.title as string, artistName: t.artist_name as string, stemsPricePence: Number(t.stems_price_pence) || 0, artistPct: Number(t.artist_pct) || 50, coverUrl: (t.cover_url as string) ?? null } : null,
      winner: w ? { title: (ws?.title as string) ?? "Winning remix", remixer: winners.get(w.remixer_id as string)?.name ?? "Remixer", prizePence: Number(w.prize_pence) || 0 } : null,
    };
  });
}

export async function loadContest(id: string): Promise<Row | null> {
  const { data, error } = await createAdminClient().from("remix_contests").select(CONTEST_COLS).eq("id", id).maybeSingle();
  return error ? null : (data as Row | null);
}

/** The live contest on a track that is still taking entries, if any. */
export async function openContestFor(trackId: string): Promise<Row | null> {
  const { data } = await createAdminClient().from("remix_contests").select(CONTEST_COLS).eq("track_id", trackId).eq("status", "live").gt("closes_at", new Date().toISOString()).limit(1);
  return (data?.[0] as Row) ?? null;
}

/** Marks a contest's prize paid once Stripe confirms it, and puts the contest live. Safe to call twice. */
export async function fulfilContestSession(session: Stripe.Checkout.Session): Promise<{ contestId: string | null; live: boolean }> {
  const contestId = session.metadata?.contest_id ?? null;
  if (session.metadata?.type !== "remix_contest" || !contestId) return { contestId: null, live: false };
  if (session.payment_status !== "paid") return { contestId, live: false };
  const admin = createAdminClient();
  const { data: updated } = await admin.from("remix_contests")
    .update({ status: "live", paid_at: new Date().toISOString(), stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null })
    .eq("id", contestId).eq("stripe_session_id", session.id).eq("status", "pending_payment")
    .select("id, host_id, title, prize_pence").maybeSingle();
  if (updated) {
    await notifyServer({ userId: updated.host_id as string, type: "remix", title: `Your remix contest is live`, body: `${updated.title}: the ${gbpWhole(Number(updated.prize_pence))} prize is held by GRID until you pick a winner.`, href: `/remix/contest/${contestId}` }).catch(() => undefined);
    return { contestId, live: true };
  }
  const { data: c } = await admin.from("remix_contests").select("status").eq("id", contestId).maybeSingle();
  return { contestId, live: c?.status === "live" || c?.status === "announced" };
}

export async function handleContestEvent(event: Stripe.Event): Promise<boolean> {
  const session = event.data.object as Stripe.Checkout.Session;
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    if (session.metadata?.type !== "remix_contest") return false;
    await fulfilContestSession(session);
    return true;
  }
  if (event.type === "checkout.session.expired") {
    if (session.metadata?.type !== "remix_contest") return false;
    if (session.metadata.contest_id) await createAdminClient().from("remix_contests").update({ status: "cancelled" }).eq("id", session.metadata.contest_id).eq("status", "pending_payment");
    return true;
  }
  return false;
}
