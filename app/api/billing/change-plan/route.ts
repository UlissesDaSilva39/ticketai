import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getProStatus, isPlan } from "@/lib/pro";
import { rateLimit } from "@/lib/rate-limit";
import { applyChange, keepCurrent, loadSubscription, previewChange, scheduledChange } from "@/lib/billing/plan-change-server";

export const dynamic = "force-dynamic";

async function me() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  return user;
}

function stripeError(e: unknown, where: string) {
  const msg = e instanceof Error ? e.message : String(e);
  console.error(`[billing/change-plan] ${where}:`, msg);
  // Card problems ("Your card was declined.") are written by Stripe for customers; anything else stays in the logs.
  const card = (e as { type?: string })?.type === "StripeCardError";
  return NextResponse.json({ error: card ? `Stripe couldn't take the payment: ${msg}` : "Stripe couldn't do that right now. Please try again." }, { status: 502 });
}

// GET /api/billing/change-plan?plan=pro|premium : what switching would do, with the exact amount due today.
// GET /api/billing/change-plan                  : a downgrade waiting for the end of the period, if any.
export async function GET(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const plan = req.nextUrl.searchParams.get("plan");
  try {
    if (!plan) {
      const l = await loadSubscription(user.id);
      if ("error" in l) return NextResponse.json({ scheduled: null });
      const s = await scheduledChange(l);
      return NextResponse.json({ scheduled: s ? { plan: s.plan, at: s.at } : null, current: l.current });
    }
    if (!isPlan(plan)) return NextResponse.json({ error: "Unknown plan" }, { status: 400 });
    const p = await previewChange(user.id, plan);
    if ("error" in p) return NextResponse.json({ error: p.error }, { status: p.status });
    return NextResponse.json(p, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return stripeError(e, "preview");
  }
}

// POST /api/billing/change-plan { plan } : switch as previewed.
//   trial: switch now, nothing charged until the trial ends
//   upgrade: charge the difference now; the upgrade only happens if the payment goes through
//   downgrade: keep the current plan until the period ends, then switch
// POST /api/billing/change-plan { action: "keep" } : cancel a waiting downgrade.
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`change-plan:${user.id}`, 5, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many plan changes. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  try {
    if (b.action === "keep") {
      const r = await keepCurrent(user.id);
      if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
      return NextResponse.json({ ...r, pro: await getProStatus(user.id) });
    }
    if (!isPlan(b.plan)) return NextResponse.json({ error: "Unknown plan" }, { status: 400 });
    const r = await applyChange(user.id, b.plan);
    if ("error" in r) return NextResponse.json({ error: r.error, payUrl: r.payUrl ?? null }, { status: r.status });
    return NextResponse.json({ ...r, pro: await getProStatus(user.id) });
  } catch (e) {
    return stripeError(e, "apply");
  }
}
