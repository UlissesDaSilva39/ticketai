// Server-only: the "Your plan" card, one-click "Don't renew", and the 14-day refund on yearly plans.
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLANS, getProStatus, syncSubscription, type Plan } from "@/lib/pro";
import { liveChanges, joinedAt } from "./terms-store";
import { priceLockUntil, isPriceSubject, planForSubject } from "./terms-core";

import { COOLING_OFF_DAYS, refundWindow, type Inv } from "./billing-core";

export { COOLING_OFF_DAYS };

export type PlanCard = {
  plan: Plan;
  name: string;
  status: string | null;
  trialing: boolean;
  interval: "month" | "year" | null;
  amountPence: number | null;
  renewsAt: string | null;
  renews: boolean;
  lockUntil: string;
  /** Yearly plan paid in the last 14 days: cancel now for this refund. */
  refund: { amountPence: number; until: string } | null;
};


async function subRow(userId: string) {
  const { data } = await createAdminClient().from("subscriptions").select("stripe_subscription_id, plan").eq("user_id", userId).maybeSingle();
  return data as { stripe_subscription_id: string | null; plan: string } | null;
}

function itemOf(sub: Stripe.Subscription) {
  const item = sub.items?.data?.[0] as unknown as { price?: { unit_amount?: number | null; recurring?: { interval?: string } | null } } | undefined;
  const interval = item?.price?.recurring?.interval;
  return { interval: interval === "year" || interval === "month" ? interval : null, amount: item?.price?.unit_amount ?? null } as const;
}

async function lockFor(userId: string, plan: Plan) {
  const [changes, joined] = await Promise.all([liveChanges().catch(() => []), joinedAt(userId).catch(() => null)]);
  const mine = changes.filter((c) => (isPriceSubject(c.subject) ? planForSubject(c.subject, c.plan) === plan : c.plan === plan));
  return priceLockUntil(mine, joined).toISOString();
}

export async function getPlanCard(userId: string): Promise<PlanCard | null> {
  const pro = await getProStatus(userId);
  if (pro.source !== "subscription" || !pro.plan) return null;
  const row = await subRow(userId);
  let interval: PlanCard["interval"] = null;
  let amount: number | null = null;
  let refund: PlanCard["refund"] = null;
  if (row?.stripe_subscription_id) {
    try {
      const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id, { expand: ["latest_invoice"] });
      const it = itemOf(sub);
      interval = it.interval;
      amount = it.amount;
      const inv = typeof sub.latest_invoice === "object" ? (sub.latest_invoice as unknown as Inv) : null;
      refund = sub.cancel_at_period_end ? null : refundWindow(interval, sub.status, inv);
    } catch (e) {
      console.error("[trust] subscription lookup failed:", e instanceof Error ? e.message : e);
    }
  }
  return {
    plan: pro.plan,
    name: PLANS[pro.plan].name,
    status: pro.status,
    trialing: pro.trialing,
    interval,
    amountPence: amount,
    renewsAt: pro.until,
    renews: !pro.cancelAtPeriodEnd,
    lockUntil: await lockFor(userId, pro.plan),
    refund,
  };
}

/** Turn renewal off (keep the plan until the period ends) or back on. */
export async function setRenewal(userId: string, renew: boolean) {
  const row = await subRow(userId);
  if (!row?.stripe_subscription_id) return { error: "You don't have a paid plan." };
  try {
    const sub = await stripe.subscriptions.update(row.stripe_subscription_id, { cancel_at_period_end: !renew });
    await syncSubscription(sub, userId);
    return { ok: true };
  } catch (e) {
    console.error("[trust] renewal change failed:", e instanceof Error ? e.message : e);
    return { error: "Couldn't update your plan just now. Please try again." };
  }
}

/** Yearly plans: cancel within 14 days of a payment and get that payment back in full. */
export async function cancelWithRefund(userId: string) {
  const row = await subRow(userId);
  if (!row?.stripe_subscription_id) return { error: "You don't have a paid plan." };
  try {
    const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id, { expand: ["latest_invoice"] });
    const inv = typeof sub.latest_invoice === "object" ? (sub.latest_invoice as unknown as Inv) : null;
    const win = refundWindow(itemOf(sub).interval, sub.status, inv);
    if (!win || !inv) return { error: `Refunds are for yearly plans, within ${COOLING_OFF_DAYS} days of a payment.` };

    const payments = await stripe.invoicePayments.list({ invoice: inv.id, limit: 5 });
    const paid = payments.data.find((p) => p.status === "paid") ?? payments.data[0];
    const pi = paid?.payment?.payment_intent;
    const piId = typeof pi === "string" ? pi : pi?.id;
    if (!piId) return { error: "We couldn't find that payment. Please contact support and we'll refund it by hand." };

    await stripe.refunds.create({ payment_intent: piId, amount: win.amountPence, reason: "requested_by_customer", metadata: { type: "pro_cooling_off", user_id: userId } }, { idempotencyKey: `pro-cooling-off-${inv.id}` });
    const cancelled = await stripe.subscriptions.cancel(sub.id);
    await syncSubscription(cancelled, userId);
    return { ok: true, refundedPence: win.amountPence };
  } catch (e) {
    console.error("[trust] cooling-off refund failed:", e instanceof Error ? e.message : e);
    return { error: "Couldn't refund just now. Please try again, or contact support." };
  }
}
