import { NextRequest, NextResponse } from "next/server";
import { audit } from "@/lib/admin/audit";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { notifyServer } from "@/lib/notify-server";

export const dynamic = "force-dynamic";

// POST /api/admin/gear-orders/<id> { action: "release" | "refund" }  (admins only)
// Settles a gear order where the buyer reported a problem.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const { data: o } = await admin.from("marketplace_orders").select("id, listing_id, buyer_id, seller_id, status, held, released_at, refunded_at, stripe_payment_intent").eq("id", id).maybeSingle();
  if (!o || !o.held) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (o.released_at || o.refunded_at || o.status !== "paid") return NextResponse.json({ error: "This order is already settled." }, { status: 409 });
  const now = new Date().toISOString();
  const tell = (userId: string, title: string, body: string) => notifyServer({ userId, type: "marketplace_sale", title, body, href: "/marketplace/orders" }).catch(() => undefined);
  if (b.action === "release") {
    await admin.from("marketplace_orders").update({ released_at: now }).eq("id", id);
    await tell(o.seller_id, "GRID released your payment", "We reviewed the order and released the payment to your balance.");
    await tell(o.buyer_id, "We've reviewed your order", "We reviewed the problem you reported and released the payment to the seller.");
  } else if (b.action === "refund") {
    try {
      if (o.stripe_payment_intent) await stripe.refunds.create({ payment_intent: o.stripe_payment_intent, metadata: { order_id: o.id, why: "admin_refund" } });
    } catch (e) {
      console.error("[admin gear refund]", e);
      return NextResponse.json({ error: "Stripe refund failed. Try again or refund in Stripe." }, { status: 502 });
    }
    await admin.from("marketplace_orders").update({ status: "refunded", refunded_at: now }).eq("id", id);
    await tell(o.buyer_id, "You've been refunded", "We reviewed your order and refunded you in full.");
    await tell(o.seller_id, "An order was refunded", "We reviewed the buyer's problem and refunded them. Message us if you disagree.");
  } else return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  await audit(gate.user.id, `gear_order.${b.action}`, { type: "gear_order", id });
  return NextResponse.json({ ok: true });
}
