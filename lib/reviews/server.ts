import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { REMIND_AFTER_DAYS, canEdit, checkReview, cleanTags, firstName, summarise, type Direction, type ReviewKind, type Summary } from "./core";
import { completedOrders, reviewableOrder, type Reviewable } from "./orders";
import { wantsNotification } from "@/lib/trust/settings";

// GRID Reviews (server). Reviews live in `reviews` (service role only). GRID Services buyer reviews
// stay in `service_reviews` (written on the service order page) and are counted in the same ratings.

export type ReviewRow = {
  id: string; order_kind: ReviewKind; order_id: string; direction: Direction; reviewer_id: string; subject_id: string;
  item_title: string; rating: number; tags: string[]; body: string | null; reply: string | null; reply_at: string | null;
  status: string; helpful_count: number; created_at: string; updated_at: string;
};
export type ShownReview = {
  id: string; source: "grid" | "service"; rating: number; tags: string[]; body: string | null; reply: string | null;
  itemTitle: string; kind: ReviewKind; reviewerName: string; createdAt: string; helpful: number; votedHelpful: boolean;
  refunded: boolean; canReply: boolean; canEdit: boolean; mine: boolean;
};

const DAY = 86400000;
const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://ticketai-grid-8779.vercel.app").replace(/\/$/, "");
const quiet = async <T,>(q: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> => { const r = await q; return r.error ? [] : ((r.data as T[]) ?? []); };
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);
export const writeHref = (kind: ReviewKind, id: string, stars?: number) => `/reviews/write?kind=${kind}&id=${id}${stars ? `&stars=${stars}` : ""}`;

async function names(ids: string[]) {
  const list = [...new Set(ids)].filter(Boolean);
  if (!list.length) return new Map<string, { full_name: string | null; username: string | null }>();
  const rows = await quiet<{ id: string; full_name: string | null; username: string | null }>(createAdminClient().from("profiles").select("id, full_name, username").in("id", list));
  return new Map(rows.map((p) => [p.id, p]));
}
const nameOf = (m: Map<string, { full_name: string | null; username: string | null }>, id: string) => { const p = m.get(id); return firstName(p?.full_name, p?.username); };

async function tell(userId: string, title: string, body: string, href: string) {
  // Review asks and replies follow the "Reviews" switches (in the app / by email).
  if (await wantsNotification(userId, "review", "app")) await notifyServer({ userId, type: "marketplace_sale", title, body, href }).catch(() => undefined);
  if (!process.env.RESEND_API_KEY || !(await wantsNotification(userId, "review", "email"))) return;
  let to: string | null = null;
  try { to = (await createAdminClient().auth.admin.getUserById(userId)).data.user?.email ?? null; } catch { to = null; }
  if (!to) return;
  await new Resend(process.env.RESEND_API_KEY).emails
    .send({ from: process.env.RESEND_FROM || "GRID <onboarding@resend.dev>", to, subject: title.slice(0, 150), text: `${body}\n\n${siteUrl()}${href}` })
    .catch((e: unknown) => console.error("[review email]", e instanceof Error ? e.message : e));
}

// ---------- writing ----------
export async function writeReview(userId: string, b: { kind: ReviewKind; orderId: string; rating: unknown; tags?: unknown; body?: unknown }): Promise<{ ok: true; id: string } | { ok: false; error: string; status: number }> {
  const o = await reviewableOrder(userId, b.kind, b.orderId);
  if (!o) return { ok: false, error: "You can review an order once it's complete (up to 60 days after).", status: 404 };
  if (o.kind === "service" && o.direction === "buyer_to_seller") return { ok: false, error: "Review this booking on its order page.", status: 409 };
  const bad = checkReview(b, o.direction);
  if (bad) return { ok: false, error: bad, status: 400 };
  const subject = o.direction === "buyer_to_seller" ? o.sellerId : o.buyerId;
  const admin = createAdminClient();
  const { data: existing } = await admin.from("reviews").select("id, created_at, reviewer_id").eq("order_kind", o.kind).eq("order_id", o.id).eq("direction", o.direction).maybeSingle();
  const row = { rating: Number(b.rating), tags: cleanTags(b.tags, o.direction), body: clean(b.body, 2000), updated_at: new Date().toISOString() };
  if (existing) {
    if (existing.reviewer_id !== userId) return { ok: false, error: "Not allowed.", status: 403 };
    if (!canEdit(existing.created_at as string)) return { ok: false, error: "Reviews can be edited for 48 hours after posting.", status: 409 };
    await admin.from("reviews").update(row).eq("id", existing.id);
    return { ok: true, id: existing.id as string };
  }
  const { data, error } = await admin.from("reviews").insert({ order_kind: o.kind, order_id: o.id, direction: o.direction, reviewer_id: userId, subject_id: subject, item_title: o.title.slice(0, 200), ...row }).select("id").single();
  if (error || !data) return { ok: false, error: error?.code === "23505" ? "You've already reviewed this order." : "Couldn't save your review. Please try again.", status: error?.code === "23505" ? 409 : 500 };
  const who = nameOf(await names([userId]), userId);
  await tell(subject, o.direction === "buyer_to_seller" ? `${who} left you a ${row.rating}★ review` : `${who} rated you as a buyer`, row.body ? `"${row.body.slice(0, 300)}"` : `${row.rating} out of 5.`, o.direction === "buyer_to_seller" ? "/reviews/mine" : "/reviews/mine?tab=buyer");
  return { ok: true, id: data.id as string };
}

export async function replyToReview(userId: string, reviewId: string, text: unknown) {
  const reply = clean(text, 1000);
  if (!reply || reply.length < 2) return { ok: false as const, error: "Write a reply.", status: 400 };
  const admin = createAdminClient();
  const { data: r } = await admin.from("reviews").select("id, subject_id, reviewer_id, direction, status").eq("id", reviewId).maybeSingle();
  if (!r || r.status !== "visible") return { ok: false as const, error: "Review not found.", status: 404 };
  if (r.subject_id !== userId) return { ok: false as const, error: "Only the person reviewed can reply.", status: 403 };
  await admin.from("reviews").update({ reply, reply_at: new Date().toISOString() }).eq("id", reviewId);
  await tell(r.reviewer_id as string, "You got a reply to your review", `"${reply.slice(0, 300)}"`, "/reviews/mine?tab=written");
  return { ok: true as const };
}

export async function toggleHelpful(userId: string, reviewId: string) {
  const admin = createAdminClient();
  const { data: r } = await admin.from("reviews").select("id, reviewer_id, status").eq("id", reviewId).maybeSingle();
  if (!r || r.status !== "visible") return { ok: false as const, error: "Review not found.", status: 404 };
  if (r.reviewer_id === userId) return { ok: false as const, error: "You can't mark your own review as helpful.", status: 400 };
  const { data: had } = await admin.from("review_helpful").select("review_id").eq("review_id", reviewId).eq("user_id", userId).maybeSingle();
  if (had) await admin.from("review_helpful").delete().eq("review_id", reviewId).eq("user_id", userId);
  else await admin.from("review_helpful").insert({ review_id: reviewId, user_id: userId });
  const { count } = await admin.from("review_helpful").select("review_id", { count: "exact", head: true }).eq("review_id", reviewId);
  await admin.from("reviews").update({ helpful_count: count ?? 0 }).eq("id", reviewId);
  return { ok: true as const, helpful: count ?? 0, voted: !had };
}

// ---------- reading ----------
/** Seller and buyer ratings for several people (seller = buyer reviews + GRID Services reviews). */
export async function ratingsFor(ids: string[]): Promise<Map<string, { seller: Summary; buyer: Summary }>> {
  const list = [...new Set(ids)].filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 300);
  const out = new Map<string, { seller: Summary; buyer: Summary }>();
  if (!list.length) return out;
  const admin = createAdminClient();
  const [grid, svc] = await Promise.all([
    quiet<{ subject_id: string; direction: Direction; rating: number; tags: string[] }>(admin.from("reviews").select("subject_id, direction, rating, tags").in("subject_id", list).eq("status", "visible").limit(20000)),
    quiet<{ seller_id: string; rating: number }>(admin.from("service_reviews").select("seller_id, rating").in("seller_id", list).limit(20000)),
  ]);
  for (const id of list) {
    const asSeller = [...grid.filter((r) => r.subject_id === id && r.direction === "buyer_to_seller"), ...svc.filter((r) => r.seller_id === id).map((r) => ({ rating: r.rating, tags: [] as string[] }))];
    const asBuyer = grid.filter((r) => r.subject_id === id && r.direction === "seller_to_buyer");
    out.set(id, { seller: summarise(asSeller), buyer: summarise(asBuyer) });
  }
  return out;
}

/** Orders that GRID refunded through the Problem centre (shown as "Refunded by GRID"). */
async function refundedByGrid(orderIds: string[]) {
  if (!orderIds.length) return new Set<string>();
  const rows = await quiet<{ order_id: string }>(createAdminClient().from("problem_cases").select("order_id").in("order_id", orderIds).in("outcome", ["refund_full", "refund_partial"]));
  return new Set(rows.map((r) => r.order_id));
}

/** Reviews about one person (as a seller or as a buyer), newest first, for showing on profiles. */
export async function reviewsAbout(personId: string, direction: Direction, viewerId: string | null, limit = 20): Promise<ShownReview[]> {
  const admin = createAdminClient();
  const [grid, svc] = await Promise.all([
    quiet<ReviewRow>(admin.from("reviews").select("*").eq("subject_id", personId).eq("direction", direction).eq("status", "visible").order("created_at", { ascending: false }).limit(limit)),
    direction === "buyer_to_seller" ? quiet<{ id: string; order_id: string; buyer_id: string; rating: number; body: string | null; reply: string | null; created_at: string }>(admin.from("service_reviews").select("id, order_id, buyer_id, rating, body, reply, created_at").eq("seller_id", personId).order("created_at", { ascending: false }).limit(limit)) : Promise.resolve([]),
  ]);
  const svcTitles = svc.length ? new Map((await quiet<{ id: string; title: string }>(admin.from("service_orders").select("id, title").in("id", svc.map((s) => s.order_id)))).map((o) => [o.id, o.title])) : new Map<string, string>();
  const [who, refunded, voted] = await Promise.all([
    names([...grid.map((r) => r.reviewer_id), ...svc.map((s) => s.buyer_id)]),
    refundedByGrid([...grid.map((r) => r.order_id), ...svc.map((s) => s.order_id)]),
    viewerId && grid.length ? quiet<{ review_id: string }>(admin.from("review_helpful").select("review_id").eq("user_id", viewerId).in("review_id", grid.map((r) => r.id))) : Promise.resolve([]),
  ]);
  const votedSet = new Set(voted.map((v) => v.review_id));
  const shown: ShownReview[] = [
    ...grid.map((r) => ({
      id: r.id, source: "grid" as const, rating: r.rating, tags: r.tags ?? [], body: r.body, reply: r.reply, itemTitle: r.item_title, kind: r.order_kind,
      reviewerName: nameOf(who, r.reviewer_id), createdAt: r.created_at, helpful: r.helpful_count ?? 0, votedHelpful: votedSet.has(r.id),
      refunded: refunded.has(r.order_id), canReply: viewerId === personId, canEdit: viewerId === r.reviewer_id && canEdit(r.created_at), mine: viewerId === r.reviewer_id,
    })),
    ...svc.map((s) => ({
      id: s.id, source: "service" as const, rating: s.rating, tags: [], body: s.body, reply: s.reply, itemTitle: svcTitles.get(s.order_id) ?? "GRID Services booking", kind: "service" as ReviewKind,
      reviewerName: nameOf(who, s.buyer_id), createdAt: s.created_at, helpful: 0, votedHelpful: false, refunded: refunded.has(s.order_id), canReply: false, canEdit: false, mine: viewerId === s.buyer_id,
    })),
  ];
  return shown.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}

/** Completed orders this member hasn't reviewed yet (both sides). */
export async function toReview(userId: string): Promise<(Reviewable & { direction: Direction; otherName: string; href: string })[]> {
  const orders = await completedOrders(userId);
  if (!orders.length) return [];
  const admin = createAdminClient();
  const [mine, svcDone] = await Promise.all([
    quiet<{ order_kind: string; order_id: string; direction: string }>(admin.from("reviews").select("order_kind, order_id, direction").eq("reviewer_id", userId).limit(5000)),
    quiet<{ order_id: string }>(admin.from("service_reviews").select("order_id").eq("buyer_id", userId).limit(5000)),
  ]);
  const done = new Set(mine.map((r) => `${r.order_kind}:${r.order_id}:${r.direction}`));
  const svc = new Set(svcDone.map((r) => r.order_id));
  const who = await names(orders.flatMap((o) => [o.buyerId, o.sellerId]));
  return orders
    .map((o) => ({ ...o, direction: (o.buyerId === userId ? "buyer_to_seller" : "seller_to_buyer") as Direction }))
    .filter((o) => !done.has(`${o.kind}:${o.id}:${o.direction}`) && !(o.kind === "service" && o.direction === "buyer_to_seller" && svc.has(o.id)))
    .map((o) => ({ ...o, otherName: nameOf(who, o.direction === "buyer_to_seller" ? o.sellerId : o.buyerId), href: o.kind === "service" && o.direction === "buyer_to_seller" ? `/services/orders/${o.id}` : writeHref(o.kind, o.id) }))
    .sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
}

/** Reviews this member wrote. */
export async function reviewsBy(userId: string) {
  const rows = await quiet<ReviewRow>(createAdminClient().from("reviews").select("*").eq("reviewer_id", userId).order("created_at", { ascending: false }).limit(100));
  const who = await names(rows.map((r) => r.subject_id));
  return rows.map((r) => ({ ...r, subjectName: nameOf(who, r.subject_id), canEdit: canEdit(r.created_at) }));
}

// ---------- asking (daily job) ----------
/** Asks both sides for a review when an order completes, and reminds once 7 days later. */
export async function runReviewAsks() {
  const admin = createAdminClient();
  const orders = await completedOrders(null, { since: new Date(Date.now() - 20 * DAY).toISOString() });
  if (!orders.length) return { asked: 0, reminded: 0 };
  const ids = orders.map((o) => o.id);
  const [asks, written, svcDone] = await Promise.all([
    quiet<{ order_kind: string; order_id: string; direction: string; asked_at: string; reminded_at: string | null }>(admin.from("review_asks").select("order_kind, order_id, direction, asked_at, reminded_at").in("order_id", ids)),
    quiet<{ order_kind: string; order_id: string; direction: string }>(admin.from("reviews").select("order_kind, order_id, direction").in("order_id", ids)),
    quiet<{ order_id: string }>(admin.from("service_reviews").select("order_id").in("order_id", ids)),
  ]);
  const askOf = new Map(asks.map((a) => [`${a.order_kind}:${a.order_id}:${a.direction}`, a]));
  const done = new Set(written.map((r) => `${r.order_kind}:${r.order_id}:${r.direction}`));
  const svc = new Set(svcDone.map((r) => r.order_id));
  const who = await names(orders.flatMap((o) => [o.buyerId, o.sellerId]));
  let asked = 0, reminded = 0;
  for (const o of orders) {
    for (const direction of ["buyer_to_seller", "seller_to_buyer"] as Direction[]) {
      // GRID Services already ask buyers on the order page.
      if (o.kind === "service" && direction === "buyer_to_seller") continue;
      const key = `${o.kind}:${o.id}:${direction}`;
      if (done.has(key) || (o.kind === "service" && direction === "buyer_to_seller" && svc.has(o.id))) continue;
      const userId = direction === "buyer_to_seller" ? o.buyerId : o.sellerId;
      const other = nameOf(who, direction === "buyer_to_seller" ? o.sellerId : o.buyerId);
      const title = direction === "buyer_to_seller" ? `How was ${o.title}?` : `How was ${other} as a buyer?`;
      const body = direction === "buyer_to_seller" ? `Rate ${other} in one tap. Your review helps other members buy with confidence.` : `Rate ${other} for ${o.title}. It helps other sellers.`;
      const a = askOf.get(key);
      if (!a) {
        const { error } = await admin.from("review_asks").insert({ order_kind: o.kind, order_id: o.id, direction, user_id: userId });
        if (error) continue;
        asked++;
        await tell(userId, title, body, writeHref(o.kind, o.id));
      } else if (!a.reminded_at && Date.now() - Date.parse(a.asked_at) >= REMIND_AFTER_DAYS * DAY) {
        const { data } = await admin.from("review_asks").update({ reminded_at: new Date().toISOString() }).eq("order_kind", o.kind).eq("order_id", o.id).eq("direction", direction).is("reminded_at", null).select("order_id");
        if (!data?.length) continue;
        reminded++;
        await tell(userId, `Reminder: ${title}`, body, writeHref(o.kind, o.id));
      }
    }
  }
  return { asked, reminded };
}

// ---------- GRID team ----------
export async function setReviewStatus(reviewId: string, status: "visible" | "removed") {
  const { data } = await createAdminClient().from("reviews").update({ status }).eq("id", reviewId).select("id").maybeSingle();
  return !!data;
}
