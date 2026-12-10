// Server-only: GRID Services orders. Buyers pay GRID; GRID holds the money and
// releases the seller's share when the buyer approves (or automatically after
// AUTO_RELEASE_DAYS). Refunds go back through Stripe. Every change is a
// conditional update on the current status, so two requests can't both apply.
import type Stripe from "stripe";
import { entitlement } from "@/lib/entitlements/server";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { AUTO_RELEASE_DAYS, BALANCE_DUE_DAYS, DEPOSIT_RATE, orderBuyerFee, type Addon, type Package } from "./catalog";

const DAY = 86_400_000;
export type Order = Record<string, unknown> & {
  id: string;
  seller_id: string;
  buyer_id: string;
  kind: "remote" | "onsite";
  title: string;
  status: string;
  price_pence: number;
  buyer_fee_pence: number;
  seller_fee_pence: number;
  total_pence: number;
  deposit_pence: number;
  balance_pence: number;
  paid_pence: number;
  refunded_pence: number;
  event_date: string | null;
  delivery_days: number | null;
  revisions_allowed: number;
  revisions_used: number;
  payment_intents: string[];
  cancellation: string | null;
  listing_id: string | null;
  created_at: string;
};

export const daysUntil = (date: string | null) => (date ? Math.floor((new Date(`${date}T12:00:00Z`).getTime() - Date.now()) / DAY) : 0);

/** Works out the money for an order. Prices always come from the listing (or an accepted quote), never the browser. */
export async function priceOrder(opts: { sellerId: string; basePence: number; addons: Addon[]; kind: "remote" | "onsite"; eventDate: string | null }) {
  const price = opts.basePence + opts.addons.reduce((s, a) => s + a.price_pence, 0);
  const fee = orderBuyerFee(opts.basePence, opts.addons);
  const total = price + fee;
  const sellerFee = Math.round(price * (await entitlement(opts.sellerId, "seller_fee_rate")));
  // On-site bookings more than a week away: 30% deposit now, the rest 7 days before.
  const deposit = opts.kind === "onsite" && daysUntil(opts.eventDate) > BALANCE_DUE_DAYS ? Math.round(total * DEPOSIT_RATE) : total;
  return { price, fee, total, sellerFee, deposit, balance: total - deposit };
}

export function pickPackage(packages: Package[], tier: unknown) {
  return packages.find((p) => p.tier === tier) ?? null;
}

export async function addEvent(orderId: string, actorId: string | null, kind: string, body?: string | null, files: unknown[] = []) {
  await createAdminClient().from("service_order_events").insert({ order_id: orderId, actor_id: actorId, kind, body: body ? body.slice(0, 4000) : null, files });
}

async function notify(userId: string, title: string, orderId: string, body?: string) {
  await notifyServer({ userId, type: "messages", title, body: body ?? null, href: `/services/orders/${orderId}` }).catch(() => undefined);
}

/** Creates a Stripe Checkout for the full amount, the deposit or the balance. */
export async function checkoutFor(order: Order, part: "full" | "deposit" | "balance", origin: string, buyerEmail?: string | null) {
  const amount = part === "balance" ? order.total_pence - order.paid_pence : part === "deposit" ? order.deposit_pence : order.total_pence;
  const label = part === "deposit" ? "Deposit" : part === "balance" ? "Balance" : "Payment";
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: order.buyer_id,
    customer_email: buyerEmail ?? undefined,
    line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: amount, product_data: { name: `${label}: ${order.title}`.slice(0, 120), description: "Held securely by GRID until the job is done" } } }],
    metadata: { type: "service_order", order_id: order.id, part },
    payment_intent_data: { metadata: { type: "service_order", order_id: order.id, part } },
    success_url: `${origin}/services/orders/${order.id}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/services/orders/${order.id}?paid=cancelled`,
  });
  await createAdminClient().from("service_orders").update(part === "balance" ? { balance_session_id: session.id } : { deposit_session_id: session.id }).eq("id", order.id);
  return session.url;
}

/** Records a paid Checkout (idempotent: the same payment is only counted once). */
export async function markServicePaid(session: Stripe.Checkout.Session) {
  const id = session.metadata?.order_id;
  if (session.metadata?.type !== "service_order" || !id || session.payment_status !== "paid") return null;
  const admin = createAdminClient();
  const { data: o } = await admin.from("service_orders").select("*").eq("id", id).maybeSingle<Order>();
  if (!o) return null;
  const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? session.id;
  if ((o.payment_intents ?? []).includes(pi)) return o;
  const amount = session.amount_total ?? 0;
  const part = session.metadata?.part;
  const paid = o.paid_pence + amount;
  let patch: Record<string, unknown>;
  if (part === "balance") {
    if (!["booked", "awaiting_balance"].includes(o.status)) return o;
    patch = { status: "booked" };
  } else {
    if (o.status !== "pending_payment") return o;
    patch =
      o.kind === "remote"
        ? { status: "in_progress", due_at: new Date(Date.now() + (o.delivery_days ?? 7) * DAY).toISOString() }
        : { status: paid >= o.total_pence || daysUntil(o.event_date) > BALANCE_DUE_DAYS ? "booked" : "awaiting_balance" };
  }
  const { data: updated } = await admin
    .from("service_orders")
    .update({ ...patch, paid_pence: paid, payment_intents: [...(o.payment_intents ?? []), pi], updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", o.status)
    .eq("paid_pence", o.paid_pence)
    .select("*")
    .maybeSingle<Order>();
  if (!updated) return (await admin.from("service_orders").select("*").eq("id", id).maybeSingle<Order>()).data;
  await addEvent(id, o.buyer_id, "paid", `${part === "balance" ? "Balance" : part === "deposit" ? "Deposit" : "Payment"} of £${(amount / 100).toFixed(2)} received. GRID holds it until the job is done.`);
  if (o.kind === "onsite" && o.event_date && part !== "balance") {
    await admin.from("service_availability").upsert({ seller_id: o.seller_id, day: o.event_date, status: "booked", order_id: o.id }, { onConflict: "seller_id,day" });
  }
  await notify(o.seller_id, part === "balance" ? `Balance paid: ${o.title}` : `New order: ${o.title}`, o.id, part === "balance" ? undefined : "The buyer has paid. GRID holds the money until the job is done.");
  return updated;
}

export async function handleServiceEvent(event: Stripe.Event): Promise<boolean> {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return false;
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.type !== "service_order") return false;
  await markServicePaid(session);
  return true;
}

/** Refunds part of what was paid, newest payment first. Returns how much was refunded. */
export async function refundOrder(o: Order, amount: number, reason: string) {
  let left = Math.min(amount, o.paid_pence - o.refunded_pence);
  let done = 0;
  for (const pi of [...(o.payment_intents ?? [])].reverse()) {
    if (left <= 0) break;
    if (!pi.startsWith("pi_")) continue;
    const intent = await stripe.paymentIntents.retrieve(pi);
    const refundable = (intent.amount_received ?? 0) - ((intent as unknown as { amount_refunded?: number }).amount_refunded ?? 0);
    const n = Math.min(left, Math.max(0, refundable));
    if (n <= 0) continue;
    await stripe.refunds.create({ payment_intent: pi, amount: n, metadata: { order_id: o.id, reason: reason.slice(0, 100) } }, { idempotencyKey: `svc-refund-${o.id}-${pi}-${o.refunded_pence + done}-${n}` });
    left -= n;
    done += n;
  }
  if (done) await createAdminClient().from("service_orders").update({ refunded_pence: o.refunded_pence + done }).eq("id", o.id);
  return done;
}

/** Pays the seller (into their GRID balance) for whatever wasn't refunded, and closes the order. */
export async function releaseOrder(o: Order, fromStatus: string, kind: "approved" | "auto_released" | "resolved", actorId: string | null, note?: string, finalStatus?: string) {
  const admin = createAdminClient();
  const fresh = (await admin.from("service_orders").select("refunded_pence, paid_pence").eq("id", o.id).maybeSingle()).data ?? o;
  const keep = o.total_pence ? Math.max(0, (fresh.paid_pence - fresh.refunded_pence) / o.total_pence) : 0;
  const earn = Math.max(0, Math.floor((o.price_pence - o.seller_fee_pence) * Math.min(1, keep)));
  const { data } = await admin
    .from("service_orders")
    .update({ status: finalStatus ?? (earn > 0 || kind !== "resolved" ? "completed" : "refunded"), released: earn > 0, seller_earn_pence: earn, completed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", o.id)
    .eq("status", fromStatus)
    .select("id")
    .maybeSingle();
  if (!data) return false;
  await addEvent(o.id, actorId, kind, note ?? (kind === "approved" ? "Buyer approved the work. Payment released to the seller." : kind === "auto_released" ? `No problem reported within ${AUTO_RELEASE_DAYS} days, so payment was released to the seller.` : "Resolved by GRID."));
  if (o.listing_id && !finalStatus) {
    const { count } = await admin.from("service_orders").select("id", { count: "exact", head: true }).eq("listing_id", o.listing_id).eq("status", "completed");
    await admin.from("service_listings").update({ orders_completed: count ?? 0 }).eq("id", o.listing_id);
  }
  if (earn > 0) await notify(o.seller_id, `You've been paid for ${o.title}`, o.id, `£${(earn / 100).toFixed(2)} is in your GRID balance.`);
  await notify(o.buyer_id, `Order complete: ${o.title}`, o.id, "Leave a review to help other members.");
  return true;
}

/** Housekeeping: auto-release, balance reminders and expiring unpaid orders. Safe to call often. */
export async function runServiceJobs(limit = 50) {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  // 1) Delivered / performed and the buyer didn't report a problem in time.
  const { data: due } = await admin.from("service_orders").select("*").in("status", ["delivered", "performed"]).lt("auto_release_at", now).limit(limit);
  for (const o of (due ?? []) as Order[]) await releaseOrder(o, o.status, "auto_released", null);
  // 2) On-site bookings fully paid whose event was more than AUTO_RELEASE_DAYS ago (seller forgot to mark it done).
  const cutoff = new Date(Date.now() - AUTO_RELEASE_DAYS * DAY).toISOString().slice(0, 10);
  const { data: past } = await admin.from("service_orders").select("*").eq("status", "booked").lt("event_date", cutoff).limit(limit);
  for (const o of (past ?? []) as Order[]) if (o.paid_pence >= o.total_pence) await releaseOrder(o, "booked", "auto_released", null);
  // 3) Deposit paid and the balance is now due.
  const dueBy = new Date(Date.now() + BALANCE_DUE_DAYS * DAY).toISOString().slice(0, 10);
  const { data: bal } = await admin.from("service_orders").select("*").eq("status", "booked").lte("event_date", dueBy).gte("event_date", today).limit(limit);
  for (const o of (bal ?? []) as Order[]) {
    if (o.paid_pence >= o.total_pence) continue;
    const { data: moved } = await admin.from("service_orders").update({ status: "awaiting_balance" }).eq("id", o.id).eq("status", "booked").select("id").maybeSingle();
    if (moved) {
      await addEvent(o.id, null, "reminder", `The balance of £${((o.total_pence - o.paid_pence) / 100).toFixed(2)} is now due.`);
      await notify(o.buyer_id, `Balance due: ${o.title}`, o.id, "Pay the balance to keep your booking.");
    }
  }
  // 4) Checkouts never paid within a day.
  await admin.from("service_orders").update({ status: "cancelled" }).eq("status", "pending_payment").lt("created_at", new Date(Date.now() - DAY).toISOString());
}

export function buyerOwesBalance(o: Order) {
  return o.kind === "onsite" && o.paid_pence > 0 && o.paid_pence < o.total_pence;
}
