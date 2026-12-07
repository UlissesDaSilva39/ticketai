import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { UUID } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { loadContest } from "@/lib/remix/contests";
import { phaseOf } from "@/lib/remix/contest-core";
import { makeOfficial } from "@/lib/remix/official";
import { gbpWhole } from "@/lib/remix/terms";
import { loadTrack } from "@/lib/remix/server";
import { signedIn } from "@/lib/remix/route-helpers";

type Row = Record<string, unknown>;

// POST /api/remix/contests/:cid/announce { winner, runnersUp: [] } (host, after the contest closes)
// The winner and runners-up become Official Remixes; the winner's cash prize goes to their Earnings;
// the entry with the most fan votes is Fan favourite. Every entrant is told the results.
export async function POST(req: NextRequest, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(cid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`remix-announce:${u.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const c = await loadContest(cid);
  if (!c || c.host_id !== u.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const phase = phaseOf(c as { status: string; closes_at: string }, Date.now());
  if (phase === "open") return NextResponse.json({ error: "You can pick winners once the contest closes." }, { status: 409 });
  if (phase !== "judging") return NextResponse.json({ error: "This contest has already been decided." }, { status: 409 });
  const b = await req.json().catch(() => ({}));
  const winner = String(b.winner ?? "");
  const runners: string[] = Array.isArray(b.runnersUp) ? [...new Set((b.runnersUp as unknown[]).map((x) => String(x)))] : [];
  const admin = createAdminClient();
  const { data: subsData } = await admin.from("remix_submissions").select("id, track_id, remixer_id, title, genre, file_path, status, contest_id").eq("contest_id", cid).eq("status", "pending");
  const subs = (subsData ?? []) as Row[];
  if (!subs.length) return NextResponse.json({ error: "Nobody entered. Cancel the contest to get the prize back." }, { status: 400 });
  const byId = (id: string) => subs.find((s) => s.id === id);
  if (!byId(winner)) return NextResponse.json({ error: "Choose a winner from the entries." }, { status: 400 });
  if (runners.length > Number(c.runners_up)) return NextResponse.json({ error: `You can choose up to ${c.runners_up} runners-up.` }, { status: 400 });
  if (runners.includes(winner) || runners.some((r) => !byId(r))) return NextResponse.json({ error: "Runners-up must be other entries." }, { status: 400 });
  const t = await loadTrack(c.track_id as string);
  if (!t) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Claim the contest first so two clicks can't announce twice.
  const now = new Date().toISOString();
  const { data: claimed } = await admin.from("remix_contests").update({ status: "announced", announced_at: now }).eq("id", cid).eq("status", "live").select("id").maybeSingle();
  if (!claimed) return NextResponse.json({ error: "This contest has already been decided." }, { status: 409 });

  const placed = [winner, ...runners];
  const made: string[] = [];
  for (const id of placed) {
    const s = byId(id)!;
    await admin.from("remix_submissions").update({ status: "approved", decided_at: now }).eq("id", id).eq("status", "pending");
    const r = await makeOfficial(admin, s, t);
    if ("error" in r) {
      // Put everything back so the host can try again.
      await admin.from("remix_submissions").update({ status: "pending", decided_at: null }).in("id", placed);
      await admin.from("remix_contests").update({ status: "live", announced_at: null }).eq("id", cid);
      return NextResponse.json({ error: r.error }, { status: 503 });
    }
    made.push(id);
  }

  const { data: votes } = await admin.from("remix_contest_votes").select("submission_id").eq("contest_id", cid);
  const count = (id: string) => (votes ?? []).filter((v) => v.submission_id === id).length;
  const fav = c.fan_vote ? [...subs].sort((a, b2) => count(b2.id as string) - count(a.id as string))[0] : null;
  const prize = Number(c.prize_pence) || 0;
  const rows = [
    { contest_id: cid, submission_id: winner, remixer_id: byId(winner)!.remixer_id, place: "winner", prize_pence: prize, votes: count(winner), created_at: now },
    ...runners.map((id) => ({ contest_id: cid, submission_id: id, remixer_id: byId(id)!.remixer_id, place: "runner_up", prize_pence: 0, votes: count(id), created_at: now })),
    ...(fav && count(fav.id as string) > 0 ? [{ contest_id: cid, submission_id: fav.id, remixer_id: fav.remixer_id, place: "fan_favourite", prize_pence: 0, votes: count(fav.id as string), created_at: now }] : []),
  ];
  const { error: resErr } = await admin.from("remix_contest_results").insert(rows);
  if (resErr) console.error("[remix/announce] results", resErr.message);
  const others = subs.filter((s) => !placed.includes(s.id as string)).map((s) => s.id as string);
  if (others.length) await admin.from("remix_submissions").update({ status: "declined", decided_at: now }).in("id", others);

  const tell = (userId: string, title: string, body: string) => notifyServer({ userId, type: "remix", title, body, href: `/remix/contest/${cid}` }).catch(() => undefined);
  const notes: Promise<unknown>[] = [];
  const seen = new Set<string>();
  for (const s of subs) {
    const who = s.remixer_id as string;
    if (seen.has(who)) continue;
    seen.add(who);
    const mine = subs.filter((x) => x.remixer_id === who).map((x) => x.id as string);
    if (mine.includes(winner)) notes.push(tell(who, `You won the ${t.title} remix contest!`, prize ? `${gbpWhole(prize)} has been added to your Earnings, and your remix is now an Official Remix.` : "Your remix is now an Official Remix on GRID Licensing."));
    else if (mine.some((m) => runners.includes(m))) notes.push(tell(who, `You're a runner-up in the ${t.title} remix contest`, "Your remix is now an Official Remix on GRID Licensing."));
    else notes.push(tell(who, `Results are in: ${t.title} remix contest`, "Thanks for entering. See the winners and hear the official remixes."));
  }
  await Promise.all(notes);
  return NextResponse.json({ ok: true, official: made.length });
}
