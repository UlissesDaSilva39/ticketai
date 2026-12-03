import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { orderActions, releaseAtAfter, RELEASE_AFTER_COLLECTED_DAYS, RELEASE_AFTER_SHIPPED_DAYS, type HeldOrder } from "@/lib/gear/catalog";
import { clean } from "@/lib/support/input";

export const dynamic = "force-dynamic";

const COLS = "id, listing_id, buyer_id, seller_id, status, held, delivery_method, paid_at, shipped_at, received_at, release_at, released_at, problem_at, refunded_at, stripe_payment_intent, total_pence";

// POST /api/marketplace/gear/orders/<id> { action, carrier?, tracking?, problem? }
//   seller: "ship" (with tracking) | "collected"
//   buyer:  "received" | "report" | "cancel" (not sent within 7 days → full refund)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const admin = createAdminClient();
  const { data: o } = await admin.from("marketplace_orders").select(COLS).eq("id", id).maybeSingle();
  if (!o || !o.held || (o.buyer_id !== user.id && o.seller_id !== user.id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const role = o.seller_id === user.id ? "seller" : "buyer";
  const can = orderActions(o as HeldOrder, role) as unknown as Record<string, boolean | undefined>;
  const b = await req.json().catch(() => ({}));
  const action = String(b.action ?? "");
  if (!can[action]) return NextResponse.json({ error: "That isn't possible on this order right now." }, { status: 409 });
  const now = new Date().toISOString();
  const { data: l } = await admin.from("marketplace_listings").select("title").eq("id", o.listing_id).maybeSingle();
  const title = l?.title ?? "your gear";
  const tell = (userId: string, t: string, body: string) => notifyServer({ userId, type: "marketplace_sale", title: t, body, href: "/marketplace/orders" }).catch(() => undefined);

  let patch: Record<string, unknown> = {};
  if (action === "ship") {
    const carrier = clean(b.carrier, 60), tracking = clean(b.tracking, 120);
    if (!carrier || !tracking) return NextResponse.json({ error: "Add the courier and tracking number." }, { status: 400 });
    patch = { shipped_at: now, carrier, tracking, release_at: releaseAtAfter(now, RELEASE_AFTER_SHIPPED_DAYS) };
    await tell(o.buyer_id, `${title} is on its way`, `${carrier}: ${tracking}. Confirm when it arrives, or report a problem.`);
  } else if (action === "collected") {
    patch = { shipped_at: now, release_at: releaseAtAfter(now, RELEASE_AFTER_COLLECTED_DAYS) };
    await tell(o.buyer_id, `Did you collect ${title}?`, `Confirm you have it, or report a problem within ${RELEASE_AFTER_COLLECTED_DAYS} days.`);
  } else if (action === "received") {
    patch = { received_at: now, released_at: now };
    await tell(o.seller_id, `The buyer has ${title}`, "Your payment has been released to your GRID balance.");
  } else if (action === "report") {
    const problem = clean(b.problem, 2000);
    if (problem.length < 10) return NextResponse.json({ error: "Tell us what's wrong (at least 10 characters)." }, { status: 400 });
    patch = { problem, problem_at: now };
    await tell(o.seller_id, `A problem was reported with ${title}`, "The payment is on hold while GRID reviews it. Check your messages.");
  } else if (action === "cancel") {
    try {
      if (o.stripe_payment_intent) await stripe.refunds.create({ payment_intent: o.stripe_payment_intent, metadata: { order_id: o.id, why: "not_sent" } });
    } catch (e) {
      console.error("[gear cancel refund]", e);
      return NextResponse.json({ error: "We couldn't refund you automatically. Please contact GRID." }, { status: 502 });
    }
    patch = { status: "refunded", refunded_at: now, problem: "Cancelled by the buyer: not sent within 7 days." };
    const { data: g } = await admin.from("marketplace_listings").select("quantity").eq("id", o.listing_id).maybeSingle();
    if (g) await admin.from("marketplace_listings").update({ quantity: (g.quantity ?? 0) + 1 }).eq("id", o.listing_id);
    await tell(o.seller_id, `Order cancelled: ${title}`, "It wasn't sent within 7 days, so the buyer was refunded.");
  }
  const { error } = await admin.from("marketplace_orders").update(patch).eq("id", o.id);
  if (error) return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
