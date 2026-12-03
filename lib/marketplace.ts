import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { announceLivePurchase } from "@/lib/live/server";

// GRID Marketplace (server-only helpers).
// Buyers pay the item price + a 10% GRID fee; sellers earn the item price.

export const MARKETPLACE_FEE_RATE = 0.1;
export const MARKETPLACE_BUCKET = "marketplace-files";
export const MARKETPLACE_KINDS = ["beat", "sample_pack", "service", "merch"] as const; // gear has its own flow (lib/gear)
export type MarketplaceKind = (typeof MARKETPLACE_KINDS)[number];
export const MIN_PRICE_PENCE = 100;
export const MAX_PRICE_PENCE = 500_000;

/** Kinds that are delivered as a download (the seller must upload a file). */
export const DOWNLOADABLE: MarketplaceKind[] = ["beat", "sample_pack"];

export const isKind = (v: unknown): v is MarketplaceKind => typeof v === "string" && (MARKETPLACE_KINDS as readonly string[]).includes(v);
export const feeFor = (pence: number) => Math.round(pence * MARKETPLACE_FEE_RATE);

/**
 * Marks a marketplace order paid once Stripe says the Checkout session is paid.
 * Safe to call more than once (from the return page and from the webhook).
 */
export async function fulfilMarketplaceSession(session: Stripe.Checkout.Session): Promise<{ orderId: string | null; paid: boolean }> {
  const orderId = session.metadata?.order_id ?? null;
  if (session.metadata?.type !== "marketplace" || !orderId) return { orderId: null, paid: false };
  if (session.payment_status !== "paid") return { orderId, paid: false };

  const admin = createAdminClient();
  const shipping = (session as unknown as { collected_information?: { shipping_details?: unknown } }).collected_information?.shipping_details
    ?? (session as unknown as { shipping_details?: unknown }).shipping_details
    ?? null;

  // Only the first caller flips pending -> paid, so counts and notifications happen once.
  const { data: updated } = await admin
    .from("marketplace_orders")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null,
      shipping,
    })
    .eq("id", orderId)
    .eq("stripe_session_id", session.id)
    .eq("status", "pending")
    .select("id, listing_id, seller_id, amount_pence")
    .maybeSingle();

  if (updated) {
    const { data: listing } = await admin.from("marketplace_listings").select("title, sales_count, kind, quantity").eq("id", updated.listing_id).maybeSingle();
    if (listing?.kind === "gear") return fulfilGearOrder(updated, listing, session);
    await admin
      .from("marketplace_listings")
      .update({ sales_count: (listing?.sales_count ?? 0) + 1 })
      .eq("id", updated.listing_id);
    await notifyServer({
      userId: updated.seller_id,
      type: "marketplace_sale",
      title: `You made a sale: ${listing?.title ?? "your listing"}`,
      body: `You earned £${(updated.amount_pence / 100).toFixed(2)}.`,
      href: "/marketplace",
    }).catch(() => undefined);
    // Bought during a GRID LIVE: show it in the room's chat.
    if (session.metadata?.live_stream_id && session.metadata?.user_id) {
      await announceLivePurchase(session.metadata.live_stream_id, session.metadata.user_id, listing?.title ?? "an item").catch(() => undefined);
    }
    return { orderId, paid: true };
  }

  const { data: existing } = await admin.from("marketplace_orders").select("status").eq("id", orderId).maybeSingle();
  return { orderId, paid: existing?.status === "paid" };
}

/** Stripe webhook hook: returns true when the event was a marketplace checkout. */
export async function handleMarketplaceEvent(event: Stripe.Event): Promise<boolean> {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return false;
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.type !== "marketplace") return false;
  await fulfilMarketplaceSession(session);
  return true;
}

/**
 * Gear: take one off the stock and tell the seller to send it. If the last one
 * was sold to someone else a moment earlier, refund this buyer straight away.
 */
async function fulfilGearOrder(
  order: { id: string; listing_id: string; seller_id: string; amount_pence: number },
  listing: { title: string; sales_count: number | null; quantity: number | null },
  session: Stripe.Checkout.Session
): Promise<{ orderId: string; paid: boolean }> {
  const admin = createAdminClient();
  const qty = listing.quantity ?? 1;
  const { data: took } = await admin
    .from("marketplace_listings")
    .update({ quantity: qty - 1, sales_count: (listing.sales_count ?? 0) + 1, updated_at: new Date().toISOString() })
    .eq("id", order.listing_id)
    .eq("quantity", qty)
    .gt("quantity", 0)
    .select("id")
    .maybeSingle();
  if (!took) {
    const { stripe } = await import("@/lib/stripe");
    const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (pi) await stripe.refunds.create({ payment_intent: pi, reason: "requested_by_customer", metadata: { order_id: order.id, why: "sold_out" } }).catch((e) => console.error("[gear] sold-out refund failed", e));
    await admin.from("marketplace_orders").update({ status: "refunded", refunded_at: new Date().toISOString(), problem: "Sold out: the last one was bought a moment earlier. Refunded automatically." }).eq("id", order.id);
    const buyer = session.metadata?.user_id;
    if (buyer) await notifyServer({ userId: buyer, type: "marketplace_sale", title: `Sorry, “${listing.title}” just sold out`, body: "Someone bought the last one a moment before you. Your payment has been refunded in full.", href: "/marketplace/orders" }).catch(() => undefined);
    return { orderId: order.id, paid: false };
  }
  // Paid an agreed offer: close it. Other open offers on a sold-out item lapse.
  const { data: paidOrder } = await admin.from("marketplace_orders").select("offer_id").eq("id", order.id).maybeSingle();
  if (paidOrder?.offer_id) await admin.from("marketplace_offers").update({ status: "paid" }).eq("id", paidOrder.offer_id);
  if (qty - 1 <= 0) await admin.from("marketplace_offers").update({ status: "expired" }).eq("listing_id", order.listing_id).in("status", ["pending", "countered", "accepted"]);
  await notifyServer({
    userId: order.seller_id,
    type: "marketplace_sale",
    title: `You sold ${listing.title}`,
    body: session.metadata?.delivery_method === "collection" ? "Message the buyer to arrange collection. Your payment is released once they have it." : "Pack it well and send it with tracking, then mark it as sent. Your payment is released once it arrives.",
    href: "/marketplace/orders",
  }).catch(() => undefined);
  return { orderId: order.id, paid: true };
}
