// Featured job posts: pinned at the top of Jobs (and shown on Network) with a Featured label.
// Paid once through Stripe. Server-only apart from the plan list (exported for the client too).
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { notifyServer } from "@/lib/notify-server";

export const FEATURE_PLANS = [
  { id: "7d", days: 7, pence: 999, label: "7 days" },
  { id: "14d", days: 14, pence: 1699, label: "14 days" },
  { id: "30d", days: 30, pence: 2999, label: "30 days" },
] as const;
export type FeaturePlan = (typeof FEATURE_PLANS)[number];
export const featurePlan = (id: unknown) => FEATURE_PLANS.find((p) => p.id === id);
export class FeatureError extends Error { constructor(msg: string, public status = 400) { super(msg); } }

/** New end date: extends a feature that is still running, otherwise starts now. */
export function featuredUntil(current: string | null | undefined, days: number, now = new Date()) {
  const base = current && new Date(current) > now ? new Date(current) : now;
  return new Date(base.getTime() + days * 864e5).toISOString();
}

export async function startFeature(u: { id: string; email?: string | null }, opportunityId: string, planId: unknown, origin: string) {
  const plan = featurePlan(planId);
  if (!plan) throw new FeatureError("Choose how long to feature it.");
  const admin = createAdminClient();
  const { data: opp, error: oErr } = await admin.from("opportunities").select("id, title, created_by").eq("id", opportunityId).maybeSingle();
  if (oErr || !opp) throw new FeatureError("Not found", 404);
  if (opp.created_by !== u.id) throw new FeatureError("You can only feature your own posts.", 403);
  const { data: row, error } = await admin.from("opportunity_features").insert({ opportunity_id: opportunityId, buyer_id: u.id, plan: plan.id, days: plan.days, amount_pence: plan.pence, status: "pending" }).select("id").single();
  if (error || !row) throw new FeatureError("Featuring is being set up. Try again soon.", 503);
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment", client_reference_id: u.id, customer_email: u.email ?? undefined,
      line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: plan.pence, product_data: { name: `Featured job post for ${plan.label}: ${String(opp.title).slice(0, 80)}` } } }],
      metadata: { type: "opportunity_feature", feature_id: row.id, user_id: u.id },
      payment_intent_data: { metadata: { type: "opportunity_feature", feature_id: row.id } },
      success_url: `${origin}/jobs?featured={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/jobs?cancelled=1`,
    });
    await admin.from("opportunity_features").update({ stripe_session_id: session.id }).eq("id", row.id);
    return session.url;
  } catch (e) {
    await admin.from("opportunity_features").update({ status: "cancelled" }).eq("id", row.id);
    console.error("[feature] stripe", e instanceof Error ? e.message : e);
    throw new FeatureError("Payments aren't available right now. Please try again.", 502);
  }
}

/** After payment: the post is featured (or its feature extended). Safe to call twice. */
export async function fulfilFeature(session: Stripe.Checkout.Session): Promise<boolean> {
  const id = session.metadata?.feature_id;
  if (session.metadata?.type !== "opportunity_feature" || !id || session.payment_status !== "paid") return false;
  const admin = createAdminClient();
  const { data: f } = await admin.from("opportunity_features")
    .update({ status: "paid", paid_at: new Date().toISOString(), stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null })
    .eq("id", id).eq("stripe_session_id", session.id).eq("status", "pending").select("opportunity_id, buyer_id, days").maybeSingle();
  if (!f) {
    const { data: ex } = await admin.from("opportunity_features").select("status").eq("id", id).maybeSingle();
    return ex?.status === "paid";
  }
  const { data: opp } = await admin.from("opportunities").select("title, featured_until").eq("id", f.opportunity_id).maybeSingle();
  const until = featuredUntil(opp?.featured_until as string | null, Number(f.days));
  await admin.from("opportunities").update({ featured_until: until }).eq("id", f.opportunity_id);
  await admin.from("opportunity_features").update({ ends_at: until }).eq("id", id);
  await notifyServer({ userId: f.buyer_id as string, type: "system", title: `“${opp?.title ?? "Your post"}” is featured`, body: `It's pinned at the top of Jobs until ${new Date(until).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.`, href: "/jobs" }).catch(() => undefined);
  return true;
}

export async function handleFeatureEvent(event: Stripe.Event): Promise<boolean> {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded" && event.type !== "checkout.session.expired") return false;
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.type !== "opportunity_feature") return false;
  if (event.type === "checkout.session.expired") {
    if (session.metadata.feature_id) await createAdminClient().from("opportunity_features").update({ status: "cancelled" }).eq("id", session.metadata.feature_id).eq("status", "pending");
    return true;
  }
  await fulfilFeature(session);
  return true;
}

/** Featured posts running now (newest first), for the Network rail. Empty before the SQL has run. */
export async function featuredOpportunities(limit = 3) {
  const { data, error } = await createAdminClient().from("opportunities").select("id, title, org, category, location, compensation, featured_until, created_by").gt("featured_until", new Date().toISOString()).order("featured_until", { ascending: false }).limit(limit);
  return error ? [] : (data ?? []);
}
