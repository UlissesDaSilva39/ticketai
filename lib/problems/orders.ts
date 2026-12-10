import { createAdminClient } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { addEvent, refundOrder, releaseOrder, type Order } from "@/lib/services/orders";
import { REPORT_WINDOW_DAYS, type OrderKind } from "./core";

// The orders a problem case can be about, and what "freeze", "refund" and "release" mean for each.
// Money always moves through the order's own Stripe payment; nothing is paid out while a case is open:
//  * gear and services already hold the payment (problem_at / "disputed" stop it being released);
//  * downloads, merch, licences and stems are left out of the seller's balance while a case is open
//    (lib/marketplace-seller.ts reads open cases).

export type OrderRef = {
  kind: OrderKind;
  id: string;
  title: string;
  buyerId: string;
  sellerId: string;
  /** What the buyer paid and can still get back, in pence. */
  refundablePence: number;
  /** Where each side sees the order. */
  buyerHref: string;
  sellerHref: string;
  /** Why it can't be reported now (null = it can). */
  blocked: string | null;
};

const DAY = 86400000;
const tooOld = (paidAt: unknown) => !!paidAt && Date.now() - Date.parse(String(paidAt)) > REPORT_WINDOW_DAYS * DAY;

export async function loadOrder(kind: OrderKind, id: string): Promise<OrderRef | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const admin = createAdminClient();
  if (kind === "gear" || kind === "digital") {
    const { data: o } = await admin.from("marketplace_orders").select("id, listing_id, buyer_id, seller_id, status, held, total_pence, amount_pence, paid_at, released_at, refunded_at, problem_at").eq("id", id).maybeSingle();
    if (!o) return null;
    const { data: l } = await admin.from("marketplace_listings").select("title, kind").eq("id", o.listing_id).maybeSingle();
    const isGear = l?.kind === "gear";
    if (isGear !== (kind === "gear")) return null;
    const blocked = o.status !== "paid" || o.refunded_at ? "This order was refunded or isn't paid." : isGear && o.released_at ? "The payment was already released to the seller. Message the seller, or contact us." : tooOld(o.paid_at) ? `Problems can be reported up to ${REPORT_WINDOW_DAYS} days after buying.` : null;
    return { kind, id: o.id, title: (l?.title as string) ?? (isGear ? "Gear" : "Purchase"), buyerId: o.buyer_id, sellerId: o.seller_id, refundablePence: Number(o.total_pence ?? o.amount_pence) || 0, buyerHref: isGear ? "/marketplace/orders" : "/orders", sellerHref: isGear ? "/marketplace/orders" : "/seller", blocked };
  }
  if (kind === "service") {
    const { data: o } = await admin.from("service_orders").select("id, title, buyer_id, seller_id, status, paid_pence, refunded_pence").eq("id", id).maybeSingle();
    if (!o) return null;
    const ok = ["in_progress", "delivered", "revision", "booked", "awaiting_balance", "performed", "disputed"].includes(o.status as string);
    return { kind, id: o.id, title: (o.title as string) ?? "Service", buyerId: o.buyer_id, sellerId: o.seller_id, refundablePence: Math.max(0, (Number(o.paid_pence) || 0) - (Number(o.refunded_pence) || 0)), buyerHref: `/services/orders/${o.id}`, sellerHref: `/services/orders/${o.id}`, blocked: ok ? null : "This booking is finished or cancelled. Message the seller, or contact us." };
  }
  if (kind === "licence") {
    const { data: o } = await admin.from("licence_deals").select("id, listing_id, buyer_id, seller_id, status, total_pence, paid_at, project_title").eq("id", id).maybeSingle();
    if (!o) return null;
    const { data: l } = await admin.from("licence_listings").select("track_title").eq("id", o.listing_id).maybeSingle();
    const blocked = o.status !== "active" ? "This licence was refunded or isn't active." : tooOld(o.paid_at) ? `Problems can be reported up to ${REPORT_WINDOW_DAYS} days after buying.` : null;
    return { kind, id: o.id, title: `Licence: ${(l?.track_title as string) ?? "track"}`, buyerId: o.buyer_id, sellerId: o.seller_id, refundablePence: Number(o.total_pence) || 0, buyerHref: `/licences/${o.id}`, sellerHref: "/licensing", blocked };
  }
  // stems
  const { data: o } = await admin.from("remix_purchases").select("id, track_id, buyer_id, seller_id, status, total_pence, paid_at").eq("id", id).maybeSingle();
  if (!o) return null;
  const { data: t } = await admin.from("remix_tracks").select("title").eq("id", o.track_id).maybeSingle();
  const blocked = o.status !== "paid" ? "This purchase was refunded or isn't paid." : !(Number(o.total_pence) > 0) ? "These stems were free, so there's nothing to refund. Message the artist instead." : tooOld(o.paid_at) ? `Problems can be reported up to ${REPORT_WINDOW_DAYS} days after buying.` : null;
  return { kind, id: o.id, title: `Stems: ${(t?.title as string) ?? "track"}`, buyerId: o.buyer_id, sellerId: o.seller_id, refundablePence: Number(o.total_pence) || 0, buyerHref: `/remix/track/${o.track_id}`, sellerHref: `/remix/track/${o.track_id}`, blocked };
}

/** Stops the payment reaching the seller while the case is open. */
export async function freeze(o: OrderRef, details: string, actorId: string) {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  if (o.kind === "gear") await admin.from("marketplace_orders").update({ problem: details.slice(0, 2000), problem_at: now }).eq("id", o.id).is("problem_at", null);
  if (o.kind === "service") {
    const { data } = await admin.from("service_orders").update({ status: "disputed", dispute_reason: details.slice(0, 2000), auto_release_at: null }).eq("id", o.id).neq("status", "disputed").select("id");
    if (data?.length) await addEvent(o.id, actorId, "dispute", details.slice(0, 2000));
  }
  // digital, licence, stems: left out of the seller's balance while the case is open (no order change).
}

async function stripeRefund(table: string, id: string, pence: number | null, caseNo: number) {
  const admin = createAdminClient();
  const { data } = await admin.from(table).select("stripe_payment_intent").eq("id", id).maybeSingle();
  const pi = (data as { stripe_payment_intent?: string | null } | null)?.stripe_payment_intent;
  if (!pi) throw new Error("No card payment found for this order.");
  await stripe.refunds.create({ payment_intent: pi, ...(pence !== null ? { amount: pence } : {}), metadata: { problem_case: String(caseNo) } }, { idempotencyKey: `problem-${caseNo}-${pence ?? "full"}` });
}

/**
 * Refunds the buyer: the full amount (pence = null) or part of it. A partial refund comes out of the seller's
 * share; GRID keeps its fee unless the refund is full. Then whatever is left goes to the seller.
 */
export async function refund(o: OrderRef, pence: number | null, caseNo: number, actorId: string | null, note: string) {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const full = pence === null || pence >= o.refundablePence;
  if (o.kind === "service") {
    const { data: so } = await admin.from("service_orders").select("*").eq("id", o.id).maybeSingle<Order>();
    if (!so) throw new Error("Order not found.");
    const amount = full ? so.paid_pence - so.refunded_pence : pence!;
    const done = await refundOrder(so, amount, `Problem case GRID-${caseNo}`);
    if (amount > 0 && done === 0) throw new Error("No card payment found for this booking.");
    const fresh = (await admin.from("service_orders").select("*").eq("id", o.id).maybeSingle<Order>()).data!;
    await releaseOrder(fresh, fresh.status as string, "resolved", actorId, note, full ? "refunded" : undefined);
    return done;
  }
  const table = o.kind === "licence" ? "licence_deals" : o.kind === "stems" ? "remix_purchases" : "marketplace_orders";
  await stripeRefund(table, o.id, full ? null : pence!, caseNo);
  if (full) {
    await admin.from(table).update(o.kind === "gear" || o.kind === "digital" ? { status: "refunded", refunded_at: now } : { status: "refunded" }).eq("id", o.id);
    return o.refundablePence;
  }
  const { data } = await admin.from(table).select("amount_pence").eq("id", o.id).maybeSingle();
  const left = Math.max(0, (Number((data as { amount_pence?: number } | null)?.amount_pence) || 0) - pence!);
  await admin.from(table).update({ amount_pence: left, ...(o.kind === "gear" ? { released_at: now } : {}) }).eq("id", o.id);
  return pence!;
}

/** Lets the payment go to the seller (the case ended without a refund). */
export async function release(o: OrderRef, actorId: string | null, note: string) {
  const admin = createAdminClient();
  if (o.kind === "gear") await admin.from("marketplace_orders").update({ released_at: new Date().toISOString() }).eq("id", o.id).is("released_at", null).is("refunded_at", null);
  if (o.kind === "service") {
    const { data: so } = await admin.from("service_orders").select("*").eq("id", o.id).maybeSingle<Order>();
    if (so && so.status === "disputed") await releaseOrder(so, "disputed", "resolved", actorId, note);
  }
  // digital, licence, stems: closing the case puts the sale back in the seller's balance.
}
