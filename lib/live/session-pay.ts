// Server-only: GRID Sessions payments (tickets, priority questions, feedback slots).
// Stripe Checkout takes the money; the host's share only counts in their balance once
// it is earned; anything that isn't earned is refunded to the buyer's card.
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { getProStatus } from "@/lib/pro";
import { ACTIVE_MEMBER_STATUSES } from "@/lib/backstage/catalog";
import { PRIVATE_REF, gbp, hostEarn, settleAction, type PurchaseKind, type PurchaseRow, type SessionState } from "./session-money";

export const SESSION_COLS = "id, host_id, title, format, status, provider, provider_ref, started_at, ended_at, scheduled_for, ticket_pence, backstage_free, priority_pence, slot_pence, slot_count, replay_days, settled_at";
export type PaidSession = {
  id: string; host_id: string; title: string; format: string | null; status: "scheduled" | "live" | "ended"; provider: "youtube" | "twitch"; provider_ref: string;
  started_at: string | null; ended_at: string | null; scheduled_for: string | null;
  ticket_pence: number | null; backstage_free: boolean; priority_pence: number | null; slot_pence: number | null; slot_count: number | null; replay_days: number | null; settled_at: string | null;
};
export const stateOf = (s: PaidSession): SessionState => ({ status: s.status, startedAt: s.started_at, endedAt: s.ended_at, replayDays: s.replay_days });

/** The session with its prices, or null (also null before the part 2 SQL has run). */
export async function loadPaidSession(id: string): Promise<PaidSession | null> {
  const { data, error } = await createAdminClient().from("live_streams").select(SESSION_COLS).eq("id", id).maybeSingle();
  return error ? null : ((data as PaidSession | null) ?? null);
}

/** Paid tickets: GRID Pro or Premium members (not on a free trial), or GRID admins. */
export async function canSellTickets(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (p?.role === "admin") return true;
  const pro = await getProStatus(userId).catch(() => null);
  return !!pro?.active && !pro.trialing && pro.source === "subscription";
}

export type Access = { allowed: boolean; via: "free" | "host" | "ticket" | "backstage" | null };

/** Who can watch a session (free sessions: everyone). */
export async function accessFor(s: PaidSession, userId: string | null): Promise<Access> {
  if (!s.ticket_pence) return { allowed: true, via: "free" };
  if (!userId) return { allowed: false, via: null };
  if (userId === s.host_id) return { allowed: true, via: "host" };
  const admin = createAdminClient();
  const { data: t } = await admin.from("session_purchases").select("id").eq("stream_id", s.id).eq("buyer_id", userId).eq("kind", "ticket").in("status", ["paid", "earned"]).limit(1);
  if (t?.length) return { allowed: true, via: "ticket" };
  if (s.backstage_free) {
    const { data: m } = await admin.from("backstage_members").select("fan_id").eq("artist_id", s.host_id).eq("fan_id", userId).in("status", ACTIVE_MEMBER_STATUSES).limit(1);
    if (m?.length) return { allowed: true, via: "backstage" };
  }
  return { allowed: false, via: null };
}

/** The real stream (and replay) link of a paid session. Only call after checking access. */
export async function privateSource(streamId: string) {
  const { data } = await createAdminClient().from("live_stream_private").select("provider, provider_ref, replay_url").eq("stream_id", streamId).maybeSingle();
  return data as { provider: "youtube" | "twitch"; provider_ref: string; replay_url: string | null } | null;
}
export const isPrivateRef = (ref: string | null | undefined) => ref === PRIVATE_REF;

const LABEL: Record<PurchaseKind, string> = { ticket: "Ticket", priority: "Priority question", slot: "A&R feedback slot" };

/** Creates the purchase and a Stripe Checkout page. Returns the page URL. */
export async function startCheckout(opts: { s: PaidSession; buyer: { id: string; email?: string | null }; kind: PurchaseKind; pence: number; origin: string; extra?: { question_body?: string; track_title?: string; track_url?: string } }) {
  const { s, buyer, kind, pence, origin, extra } = opts;
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("session_purchases")
    .insert({ stream_id: s.id, buyer_id: buyer.id, host_id: s.host_id, kind, amount_pence: pence, host_earn_pence: hostEarn(kind, pence), ...(extra ?? {}) })
    .select("id")
    .single();
  if (error || !row) throw new Error(error?.message ?? "insert failed");
  const back = `${origin}/live/${s.id}`;
  const cs = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: buyer.id,
    customer_email: buyer.email ?? undefined,
    expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
    line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: pence, product_data: { name: `${LABEL[kind]}: ${s.title}`.slice(0, 250), description: kind === "ticket" ? "GRID Sessions ticket. Full refund if the session is cancelled." : kind === "priority" ? "Answered next, or refunded automatically." : "Played live with feedback, or refunded automatically." } } }],
    metadata: { type: "session_purchase", purchase_id: row.id, user_id: buyer.id, stream_id: s.id },
    success_url: `${back}?session_pay=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${back}?session_pay=cancelled`,
  });
  await admin.from("session_purchases").update({ stripe_session_id: cs.id }).eq("id", row.id);
  return cs.url;
}

/** Marks a purchase as paid exactly once (return page and webhook both call it). */
export async function markPurchasePaid(cs: Stripe.Checkout.Session) {
  const id = cs.metadata?.purchase_id;
  if (cs.metadata?.type !== "session_purchase" || !id || cs.payment_status !== "paid") return null;
  const admin = createAdminClient();
  const { data: p } = await admin
    .from("session_purchases")
    .update({ status: "paid", paid_at: new Date().toISOString(), stripe_session_id: cs.id })
    .eq("id", id)
    .eq("status", "pending_payment")
    .select("id, stream_id, buyer_id, host_id, kind, amount_pence, question_body, track_title")
    .maybeSingle();
  if (p) await afterPaid(p as { id: string; stream_id: string; buyer_id: string; host_id: string; kind: PurchaseKind; amount_pence: number; question_body: string | null; track_title: string | null });
  return (await admin.from("session_purchases").select("id, status, kind").eq("id", id).maybeSingle()).data;
}

async function afterPaid(p: { id: string; stream_id: string; buyer_id: string; host_id: string; kind: PurchaseKind; amount_pence: number; question_body: string | null; track_title: string | null }) {
  const admin = createAdminClient();
  const s = await loadPaidSession(p.stream_id);
  if (!s) return;
  if (p.kind === "priority" && p.question_body) {
    const { data: q } = await admin.from("live_questions").insert({ stream_id: p.stream_id, user_id: p.buyer_id, body: p.question_body, priority: true }).select("id").single();
    if (q) await admin.from("session_purchases").update({ question_id: q.id }).eq("id", p.id);
    await notifyServer({ userId: p.host_id, type: "live", title: `New priority question (${gbp(p.amount_pence)})`, body: p.question_body.slice(0, 140), href: `/live/${p.stream_id}` }).catch(() => undefined);
  }
  if (p.kind === "slot") {
    // Too many slots sold at once (two people paid for the last one): refund the extra one.
    const { count } = await admin.from("session_purchases").select("id", { count: "exact", head: true }).eq("stream_id", p.stream_id).eq("kind", "slot").in("status", ["paid", "earned"]).lte("paid_at", new Date().toISOString());
    if (s.slot_count !== null && (count ?? 0) > s.slot_count) {
      await admin.from("session_purchases").update({ slot_state: "skipped" }).eq("id", p.id);
      await refundPurchase(p.id, "All the feedback slots were taken: you've been refunded.");
      return;
    }
    await admin.from("session_purchases").update({ slot_state: "queued" }).eq("id", p.id);
  }
  // A ticket bought for the replay (session already over) is earned straight away.
  if (p.kind === "ticket" && s.status === "ended" && s.started_at) await earnPurchase(p.id);
}

export async function handleSessionPurchaseEvent(event: Stripe.Event): Promise<boolean> {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return false;
  const cs = event.data.object as Stripe.Checkout.Session;
  if (cs.metadata?.type !== "session_purchase") return false;
  await markPurchasePaid(cs);
  return true;
}

/** Pays the host (counts in their balance from now). */
export async function earnPurchase(id: string) {
  const { data } = await createAdminClient().from("session_purchases").update({ status: "earned", settled_at: new Date().toISOString() }).eq("id", id).eq("status", "paid").select("id").maybeSingle();
  return !!data;
}

/** Refunds the buyer in full. Safe to call twice; on a Stripe error it is retried by the daily job. */
export async function refundPurchase(id: string, why = "Your payment is on its way back to your card.") {
  const admin = createAdminClient();
  const { data: p } = await admin.from("session_purchases").update({ status: "refunding" }).eq("id", id).eq("status", "paid").select("id, buyer_id, stream_id, kind, stripe_session_id").maybeSingle();
  if (!p) return false;
  try {
    if (p.stripe_session_id) {
      const cs = await stripe.checkout.sessions.retrieve(p.stripe_session_id);
      const pi = typeof cs.payment_intent === "string" ? cs.payment_intent : cs.payment_intent?.id;
      if (pi) await stripe.refunds.create({ payment_intent: pi }, { idempotencyKey: `session-refund-${p.id}` });
    }
    await admin.from("session_purchases").update({ status: "refunded", settled_at: new Date().toISOString() }).eq("id", p.id).eq("status", "refunding");
    await notifyServer({ userId: p.buyer_id, type: "live", title: `Refunded: ${LABEL[p.kind as PurchaseKind].toLowerCase()}`, body: why, href: `/live/${p.stream_id}` }).catch(() => undefined);
    return true;
  } catch (e) {
    console.error("[sessions] refund failed", p.id, e instanceof Error ? e.message : e);
    await admin.from("session_purchases").update({ status: "paid" }).eq("id", p.id).eq("status", "refunding");
    return false;
  }
}

/** Pays out or refunds every paid purchase of a session that is ready. Safe to call often. */
export async function settleSession(streamId: string) {
  const s = await loadPaidSession(streamId);
  if (!s) return { earned: 0, refunded: 0 };
  const admin = createAdminClient();
  const { data: rows } = await admin.from("session_purchases").select("id, kind, status, paid_at, slot_state, question_id").eq("stream_id", streamId).eq("status", "paid").limit(5000);
  const qIds = (rows ?? []).map((r) => r.question_id).filter((x): x is string => !!x);
  const { data: qs } = qIds.length ? await admin.from("live_questions").select("id, answered_at, hidden").in("id", qIds) : { data: [] as { id: string; answered_at: string | null; hidden: boolean }[] };
  const q = new Map((qs ?? []).map((x) => [x.id, x]));
  let earned = 0, refunded = 0;
  for (const r of rows ?? []) {
    const row: PurchaseRow = { id: r.id, kind: r.kind as PurchaseKind, status: r.status, paid_at: r.paid_at, slot_state: r.slot_state, question_answered: !!(r.question_id && q.get(r.question_id)?.answered_at), question_hidden: !!(r.question_id && q.get(r.question_id)?.hidden) };
    const act = settleAction(row, stateOf(s));
    if (act === "earn" && (await earnPurchase(r.id))) earned++;
    if (act === "refund") {
      const why = s.status === "ended" && !s.started_at ? "The session was cancelled, so you've been refunded in full." : row.kind === "priority" ? "Your priority question wasn't answered, so you've been refunded." : row.kind === "slot" ? "Your track wasn't played, so you've been refunded." : undefined;
      if (await refundPurchase(r.id, why)) refunded++;
    }
  }
  if (s.status === "ended") {
    const { count } = await admin.from("session_purchases").select("id", { count: "exact", head: true }).eq("stream_id", streamId).in("status", ["paid", "refunding"]);
    if (!count) await admin.from("live_streams").update({ settled_at: new Date().toISOString() }).eq("id", streamId).is("settled_at", null);
  }
  return { earned, refunded };
}

/** Daily safety net: settle ended sessions, and cancel paid sessions that never started (a day late). */
export async function settleDue(limit = 50) {
  const admin = createAdminClient();
  const dayAgo = new Date(Date.now() - 86400000).toISOString();
  const { data: stale, error } = await admin.from("live_streams").select("id").eq("status", "scheduled").lt("scheduled_for", dayAgo).not("ticket_pence", "is", null).limit(limit);
  if (error) return { sessions: 0 };
  for (const s of stale ?? []) await admin.from("live_streams").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", s.id).eq("status", "scheduled");
  // Live sessions forgotten for 12 hours are ended too, so buyers aren't left waiting.
  await admin.from("live_streams").update({ status: "ended", ended_at: new Date().toISOString() }).eq("status", "live").lt("started_at", new Date(Date.now() - 12 * 3600000).toISOString()).not("format", "is", null);
  const { data: open } = await admin.from("live_streams").select("id").eq("status", "ended").is("settled_at", null).not("format", "is", null).limit(limit);
  for (const s of open ?? []) await settleSession(s.id);
  return { sessions: (open ?? []).length };
}
