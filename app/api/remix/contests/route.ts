import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlement } from "@/lib/entitlements/server";
import { feePercentLabel } from "@/lib/fees";
import { stripe } from "@/lib/stripe";
import { rateLimit } from "@/lib/rate-limit";
import { UUID, hiddenUserIds } from "@/lib/privacy/blocks";
import { gridFeeFor } from "@/lib/licensing/agreement";
import { CONTEST_COLS, contestCards } from "@/lib/remix/contests";
import { MAX_DAYS, MIN_DAYS, PRIZE_MAX, PRIZE_MIN, closesAtFor } from "@/lib/remix/contest-core";
import { loadTrack } from "@/lib/remix/server";
import { signedIn, text } from "@/lib/remix/route-helpers";

export const dynamic = "force-dynamic";

// GET /api/remix/contests?mine=1 : live contests (featured first) and recent winners; or my own contests.
export async function GET(req: NextRequest) {
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  const admin = createAdminClient();
  if (req.nextUrl.searchParams.get("mine") === "1") {
    const { data } = await admin.from("remix_contests").select(CONTEST_COLS).eq("host_id", u.id).order("created_at", { ascending: false }).limit(30);
    return NextResponse.json({ contests: await contestCards(data ?? []) });
  }
  const [liveRes, doneRes, hidden] = await Promise.all([
    admin.from("remix_contests").select(CONTEST_COLS).eq("status", "live").order("closes_at", { ascending: true }).limit(40),
    admin.from("remix_contests").select(CONTEST_COLS).eq("status", "announced").order("announced_at", { ascending: false }).limit(6),
    hiddenUserIds(u.id),
  ]);
  if (liveRes.error) return NextResponse.json({ ready: false, live: [], winners: [] });
  const visible = (rows: Record<string, unknown>[]) => rows.filter((r) => !hidden.includes(r.host_id as string));
  const live = (await contestCards(visible(liveRes.data ?? []))).sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.phase === "open") - Number(a.phase === "open"));
  return NextResponse.json({ ready: true, live, winners: await contestCards(visible(doneRes.data ?? [])) });
}

// POST /api/remix/contests { trackId, title, brief, prizePence, runnersUp, fanVote, closesOn: "YYYY-MM-DD" }
// Pro / Premium only. A cash prize is paid now (prize + GRID fee) and held until the winners are announced.
export async function POST(req: NextRequest) {
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!rateLimit(`remix-contest:${u.id}`, 10, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  if (!(await entitlement(u.id, "remix_contests"))) return NextResponse.json({ error: "Running remix contests is part of GRID Pro.", upgrade: "/pro" }, { status: 402 });
  const b = await req.json().catch(() => ({}));
  const trackId = String(b.trackId ?? "");
  if (!UUID.test(trackId)) return NextResponse.json({ error: "Choose one of your tracks open for remixes." }, { status: 400 });
  const t = await loadTrack(trackId);
  if (!t || t.owner_id !== u.id) return NextResponse.json({ error: "Choose one of your tracks open for remixes." }, { status: 400 });
  if (t.status !== "open") return NextResponse.json({ error: "Open the track for remixes first." }, { status: 400 });
  const title = text(b.title, 140), brief = String(b.brief ?? "").trim().slice(0, 2000);
  if (title.length < 3) return NextResponse.json({ error: "Give the contest a title." }, { status: 400 });
  if (brief.length < 10) return NextResponse.json({ error: "Tell remixers what you're looking for (at least a sentence)." }, { status: 400 });
  const prize = Math.round(Number(b.prizePence ?? 0));
  if (!(prize === 0 || (prize >= PRIZE_MIN && prize <= PRIZE_MAX))) return NextResponse.json({ error: "The cash prize can be none, or between £10 and £5,000." }, { status: 400 });
  const runnersUp = Math.round(Number(b.runnersUp ?? 2));
  if (!(runnersUp >= 0 && runnersUp <= 5)) return NextResponse.json({ error: "Choose 0 to 5 runners-up." }, { status: 400 });
  const day = String(b.closesOn ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return NextResponse.json({ error: "Choose a closing date." }, { status: 400 });
  const closesAt = closesAtFor(day);
  const days = (Date.parse(closesAt) - Date.now()) / 864e5;
  if (!(days >= MIN_DAYS && days <= MAX_DAYS + 1)) return NextResponse.json({ error: `The contest must run between ${MIN_DAYS} and ${MAX_DAYS} days.` }, { status: 400 });

  const admin = createAdminClient();
  const { data: existing } = await admin.from("remix_contests").select("id, status, closes_at").eq("track_id", trackId).in("status", ["live", "pending_payment"]);
  if ((existing ?? []).some((c) => c.status === "live" || c.status === "pending_payment")) return NextResponse.json({ error: "This track already has a contest. Announce or cancel it first." }, { status: 409 });

  const feeRate = prize > 0 ? await entitlement(u.id, "seller_fee_rate") : 0;
  const fee = prize > 0 ? gridFeeFor(prize, feeRate) : 0;
  const now = new Date().toISOString();
  const { data: c, error } = await admin.from("remix_contests").insert({
    track_id: trackId, host_id: u.id, title, brief, prize_pence: prize, fee_pence: fee, runners_up: runnersUp, fan_vote: b.fanVote !== false,
    featured: !!(await entitlement(u.id, "remix_contest_featured")), closes_at: closesAt, status: prize > 0 ? "pending_payment" : "live", created_at: now,
  }).select("id").single();
  if (error || !c) return NextResponse.json({ error: "Remix contests are being set up. Try again soon." }, { status: 503 });
  if (prize === 0) return NextResponse.json({ id: c.id, live: true });

  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: u.id,
      customer_email: u.email ?? undefined,
      line_items: [
        { quantity: 1, price_data: { currency: "gbp", unit_amount: prize, product_data: { name: `Remix contest prize: ${title}`, description: "Held by GRID and paid to the winner you choose. Refunded if nobody enters." } } },
        ...(fee > 0 ? [{ quantity: 1, price_data: { currency: "gbp", unit_amount: fee, product_data: { name: `GRID fee (${feePercentLabel(feeRate)})` } } }] : []),
      ],
      metadata: { type: "remix_contest", contest_id: c.id, user_id: u.id },
      payment_intent_data: { metadata: { type: "remix_contest", contest_id: c.id } },
      success_url: `${origin}/remix/contest/${c.id}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/remix/contest/new?track=${trackId}&cancelled=1`,
    });
    await admin.from("remix_contests").update({ stripe_session_id: session.id }).eq("id", c.id);
    return NextResponse.json({ id: c.id, url: session.url });
  } catch (e) {
    await admin.from("remix_contests").update({ status: "cancelled" }).eq("id", c.id);
    console.error("[remix/contests] stripe", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Payments aren't available right now. Please try again." }, { status: 502 });
  }
}
