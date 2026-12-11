// Server-only: switching an existing subscription between Pro and Premium in Stripe.
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensurePlanProduct, getProStatus, isPlan, planPrice, syncSubscription, type Plan } from "@/lib/pro";
import { changeKind, type Preview } from "./plan-change";

type Loaded = { sub: Stripe.Subscription; item: Stripe.SubscriptionItem; interval: "month" | "year"; periodEnd: string | null; trialing: boolean; trialEnd: string | null; current: Plan };
const iso = (t: number | null | undefined) => (t ? new Date(t * 1000).toISOString() : null);

export async function loadSubscription(userId: string): Promise<Loaded | { error: string; status: number }> {
  const status = await getProStatus(userId);
  if (status.source !== "subscription" || !status.plan) return { error: "You don't have a paid plan to switch.", status: 400 };
  const { data: row } = await createAdminClient().from("subscriptions").select("stripe_subscription_id").eq("user_id", userId).maybeSingle();
  if (!row?.stripe_subscription_id) return { error: "Subscription not found.", status: 404 };
  const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id as string);
  const item = sub.items.data[0];
  if (!item) return { error: "Subscription has no items.", status: 400 };
  const anySub = sub as unknown as { current_period_end?: number };
  const anyItem = item as unknown as { current_period_end?: number };
  return {
    sub, item, interval: item.price?.recurring?.interval === "year" ? "year" : "month",
    periodEnd: iso(anyItem.current_period_end ?? anySub.current_period_end), trialing: sub.status === "trialing", trialEnd: iso(sub.trial_end),
    current: isPlan(sub.metadata?.plan) ? (sub.metadata.plan as Plan) : status.plan,
  };
}

async function priceData(plan: Plan, interval: "month" | "year") {
  return { currency: "gbp", unit_amount: planPrice(plan, interval), recurring: { interval }, product: await ensurePlanProduct(plan) };
}

/** A downgrade waiting for the end of the period (a Stripe subscription schedule with a second phase). */
export async function scheduledChange(l: Loaded): Promise<{ plan: Plan; at: string; scheduleId: string } | null> {
  const id = typeof l.sub.schedule === "string" ? l.sub.schedule : l.sub.schedule?.id;
  if (!id) return null;
  const s = await stripe.subscriptionSchedules.retrieve(id);
  if (s.status !== "active" && s.status !== "not_started") return null;
  const next = s.phases.find((p) => p.start_date * 1000 > Date.now());
  const plan = next?.metadata?.plan;
  return next && isPlan(plan) ? { plan, at: new Date(next.start_date * 1000).toISOString(), scheduleId: s.id } : null;
}

/** What would happen, with the exact amount Stripe would charge today for an upgrade. */
export async function previewChange(userId: string, plan: Plan): Promise<Preview | { error: string; status: number }> {
  const l = await loadSubscription(userId);
  if ("error" in l) return l;
  const kind = changeKind(l.current, plan, l.trialing);
  let amountNow: number | null = null;
  if (kind === "upgrade_now") {
    const inv = await stripe.invoices.createPreview({
      customer: typeof l.sub.customer === "string" ? l.sub.customer : l.sub.customer.id,
      subscription: l.sub.id,
      subscription_details: { items: [{ id: l.item.id, price_data: await priceData(plan, l.interval) }], proration_behavior: "always_invoice" },
    });
    amountNow = Math.max(0, inv.amount_due ?? 0);
  }
  const sched = await scheduledChange(l).catch(() => null);
  return {
    kind, from: l.current, to: plan, interval: l.interval, pricePence: planPrice(plan, l.interval), amountNowPence: amountNow,
    at: kind === "trial_switch" ? l.trialEnd : l.periodEnd, scheduled: sched ? { plan: sched.plan, at: sched.at } : null,
  };
}

/** Cancels a waiting downgrade (the member keeps their current plan). */
export async function keepCurrent(userId: string) {
  const l = await loadSubscription(userId);
  if ("error" in l) return l;
  const sched = await scheduledChange(l);
  if (sched) await stripe.subscriptionSchedules.release(sched.scheduleId);
  return { ok: true as const, kept: l.current };
}

export type ApplyResult = { ok: true; kind: Preview["kind"]; plan: Plan; at: string | null; chargedPence?: number } | { error: string; status: number; payUrl?: string | null };

/** Makes the change the confirmation described. */
export async function applyChange(userId: string, plan: Plan): Promise<ApplyResult> {
  const l = await loadSubscription(userId);
  if ("error" in l) return l;
  const kind = changeKind(l.current, plan, l.trialing);
  // Any earlier "move at the end of the period" is replaced by this decision.
  const pending = await scheduledChange(l).catch(() => null);
  if (kind === "same") {
    if (pending) await stripe.subscriptionSchedules.release(pending.scheduleId);
    return { ok: true, kind, plan, at: null };
  }
  if (pending) await stripe.subscriptionSchedules.release(pending.scheduleId);
  const items = [{ id: l.item.id, price_data: await priceData(plan, l.interval) }];

  if (kind === "trial_switch") {
    const updated = await stripe.subscriptions.update(l.sub.id, { items, proration_behavior: "none", metadata: { ...l.sub.metadata, type: "pro", plan, user_id: userId } });
    await syncSubscription(updated, userId);
    return { ok: true, kind, plan, at: l.trialEnd };
  }

  if (kind === "upgrade_now") {
    // The upgrade only happens if the payment goes through (no free upgrade on a failed card).
    const updated = await stripe.subscriptions.update(l.sub.id, { items, proration_behavior: "always_invoice", payment_behavior: "pending_if_incomplete", expand: ["latest_invoice"] });
    if (updated.pending_update) {
      const inv = updated.latest_invoice && typeof updated.latest_invoice !== "string" ? updated.latest_invoice : null;
      return { error: "Your bank needs you to confirm this payment before we can upgrade you.", status: 402, payUrl: inv?.hosted_invoice_url ?? null };
    }
    const final = await stripe.subscriptions.update(l.sub.id, { metadata: { ...l.sub.metadata, type: "pro", plan, user_id: userId } });
    await syncSubscription(final, userId);
    const inv = updated.latest_invoice && typeof updated.latest_invoice !== "string" ? updated.latest_invoice : null;
    return { ok: true, kind, plan, at: l.periodEnd, chargedPence: inv?.amount_paid ?? undefined };
  }

  // Downgrade: keep the current plan until the period ends, then switch (no refund needed).
  const s = await stripe.subscriptionSchedules.create({ from_subscription: l.sub.id });
  const first = s.phases[0];
  const end = Math.floor(Date.parse(l.periodEnd ?? new Date().toISOString()) / 1000);
  await stripe.subscriptionSchedules.update(s.id, {
    end_behavior: "release",
    phases: [
      { items: [{ price: l.item.price.id, quantity: 1 }], start_date: first.start_date, end_date: end, metadata: { ...l.sub.metadata, plan: l.current } },
      { items: [{ price_data: await priceData(plan, l.interval), quantity: 1 }], proration_behavior: "none", metadata: { ...l.sub.metadata, type: "pro", plan, user_id: userId } },
    ],
  } as Stripe.SubscriptionScheduleUpdateParams);
  return { ok: true, kind, plan, at: l.periodEnd };
}
