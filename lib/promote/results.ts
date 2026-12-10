// Server-only: what a boost actually did (views, clicks, new followers, sales), the Boost page data,
// end-of-boost reports, refunds of unused days when a boosted item is removed, and the "doing well" nudge.
import { createHash } from "crypto";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { isPromoKind, PROMO_KINDS, PROMO_PLANS, type PromoKind } from "./catalog";
import { pounds, suggest, timesUsual, unusedDaysRefund, type Candidate } from "./boost-core";
import { isPublicNow } from "@/lib/posts/kinds";

type Row = Record<string, unknown>;
const DAY = 86_400_000;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => {
  const r = await q;
  return r.error ? [] : r.data ?? [];
};
const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
  const r = await q;
  return r.error ? 0 : r.count ?? 0;
};

export type BoostEvent = { kind: string; id: string; type: "view" | "click" };

/** A stable, private key per viewer per day (member id, or a daily hash of the visitor's connection). */
export function viewerKey(userId: string | null, ip: string, ua: string, day = new Date().toISOString().slice(0, 10)) {
  if (userId) return `u:${userId}`;
  return `a:${createHash("sha256").update(`${ip}|${ua}|${day}|grid-boost`).digest("hex").slice(0, 32)}`;
}

/** Counts views and clicks on items that are boosted right now (once per viewer per day; owners don't count). */
export async function recordEvents(events: BoostEvent[], viewer: string, viewerUserId: string | null) {
  const admin = createAdminClient();
  const valid = events.filter((e) => isPromoKind(e.kind) && /^[0-9a-f-]{36}$/i.test(e.id) && (e.type === "view" || e.type === "click")).slice(0, 30);
  if (!valid.length) return 0;
  const now = new Date().toISOString();
  const { data: boosts } = await admin.from("boosts").select("id, kind, ref_id, owner_id").eq("status", "active").gt("ends_at", now).in("ref_id", [...new Set(valid.map((e) => e.id))]);
  const day = now.slice(0, 10);
  const rows: Row[] = [];
  for (const e of valid) {
    for (const b of boosts ?? []) {
      if (b.kind !== e.kind || b.ref_id !== e.id || b.owner_id === viewerUserId) continue;
      rows.push({ boost_id: b.id, type: e.type, viewer, day });
    }
  }
  if (!rows.length) return 0;
  const { error } = await admin.from("boost_events").upsert(rows, { onConflict: "boost_id,type,viewer,day", ignoreDuplicates: true });
  if (error) console.error("[boost events]", error.message);
  return rows.length;
}

async function stats(boostId: string) {
  const admin = createAdminClient();
  const [views, clicks] = await Promise.all([
    count(admin.from("boost_events").select("boost_id", { count: "exact", head: true }).eq("boost_id", boostId).eq("type", "view")),
    count(admin.from("boost_events").select("boost_id", { count: "exact", head: true }).eq("boost_id", boostId).eq("type", "click")),
  ]);
  return { views, clicks };
}

type BoostRow = { id: string; owner_id: string; kind: PromoKind; ref_id: string; plan: string; amount_pence: number; starts_at: string | null; ends_at: string | null; status: string; refunded_pence?: number; ended_reason?: string | null };
export type Outcome = { views: number; clicks: number; followers: number; usualFollowers: number; followersNote: string | null; extra: { label: string; value: number } | null };

/** Results for one boost, measured over the time it ran (and compared with the same time just before). */
export async function outcome(b: BoostRow, now = new Date()): Promise<Outcome> {
  const admin = createAdminClient();
  const start = b.starts_at ?? now.toISOString();
  const end = new Date(Math.min(now.getTime(), new Date(b.ends_at ?? now.toISOString()).getTime())).toISOString();
  const span = new Date(end).getTime() - new Date(start).getTime();
  const before = new Date(new Date(start).getTime() - Math.max(span, DAY)).toISOString();
  const [{ views, clicks }, followers, usualFollowers] = await Promise.all([
    stats(b.id),
    count(admin.from("follows").select("id", { count: "exact", head: true }).eq("target_id", b.owner_id).gte("created_at", start).lte("created_at", end)),
    count(admin.from("follows").select("id", { count: "exact", head: true }).eq("target_id", b.owner_id).gte("created_at", before).lt("created_at", start)),
  ]);
  let extra: Outcome["extra"] = null;
  if (b.kind === "listing") extra = { label: "sales", value: await count(admin.from("marketplace_orders").select("id", { count: "exact", head: true }).eq("listing_id", b.ref_id).eq("status", "paid").gte("paid_at", start).lte("paid_at", end)) };
  else if (b.kind === "service") extra = { label: "orders", value: await count(admin.from("service_orders").select("id", { count: "exact", head: true }).eq("listing_id", b.ref_id).gte("created_at", start).lte("created_at", end)) };
  else if (b.kind === "group") extra = { label: "joined", value: await count(admin.from("grid_group_members").select("user_id", { count: "exact", head: true }).eq("group_id", b.ref_id).gte("created_at", start).lte("created_at", end)) };
  else if (b.kind === "post") extra = { label: "likes", value: await count(admin.from("post_likes").select("post_id", { count: "exact", head: true }).eq("post_id", b.ref_id).gte("created_at", start).lte("created_at", end)) };
  else if (b.kind === "profile") extra = { label: "profile views", value: await count(admin.from("profile_views").select("id", { count: "exact", head: true }).eq("viewed_id", b.owner_id).gte("viewed_at", start).lte("viewed_at", end)) };
  return { views, clicks, followers, usualFollowers, followersNote: timesUsual(followers, usualFollowers), extra };
}

/** Title and link for a boosted item ("" title when it no longer exists). */
async function itemInfo(kind: PromoKind, refId: string, ownerId: string): Promise<{ title: string; href: string; gone: boolean }> {
  const admin = createAdminClient();
  const short = (t: unknown) => { const s = String(t ?? "").replace(/\s+/g, " ").trim(); return s.length > 70 ? `${s.slice(0, 67)}…` : s; };
  if (kind === "profile") {
    const { data } = await admin.from("profiles").select("username").eq("id", ownerId).maybeSingle();
    return { title: "Your profile", href: data?.username ? `/u/${data.username}` : "/epk", gone: false };
  }
  if (kind === "post") {
    const { data } = await admin.from("posts").select("*").eq("id", refId).maybeSingle();
    return { title: short(data?.audio_title || data?.body) || "Your post", href: `/post/${refId}`, gone: !data || !isPublicNow(data) };
  }
  if (kind === "listing") {
    const { data } = await admin.from("marketplace_listings").select("title, status, kind").eq("id", refId).maybeSingle();
    return { title: short(data?.title) || "Your listing", href: data?.kind === "gear" ? `/marketplace/gear/${refId}` : "/marketplace", gone: !data || data.status !== "active" };
  }
  if (kind === "service") {
    const { data } = await admin.from("service_listings").select("title, status").eq("id", refId).maybeSingle();
    return { title: short(data?.title) || "Your service", href: `/services/${refId}`, gone: !data || data.status !== "active" };
  }
  if (kind === "group") {
    const { data } = await admin.from("grid_groups").select("name, slug").eq("id", refId).maybeSingle();
    return { title: short(data?.name) || "Your group", href: `/groups/${data?.slug ?? refId}`, gone: !data };
  }
  const { data } = await admin.from("live_streams").select("title, status").eq("id", refId).maybeSingle();
  return { title: short(data?.title) || "Your live", href: `/live/${refId}`, gone: !data || data.status === "ended" };
}

/** Everything for the Boost page. */
export async function hubData(userId: string) {
  const admin = createAdminClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const week = new Date(now.getTime() - 7 * DAY).toISOString();
  const [posts, listings, lives, services, groups, profile, boosts, members, profileViews, newFollowers] = await Promise.all([
    quiet(admin.from("posts").select("*").eq("author_id", userId).order("created_at", { ascending: false }).limit(12)),
    quiet(admin.from("marketplace_listings").select("id, title, price_pence, created_at, sales_count, kind").eq("seller_id", userId).eq("status", "active").order("created_at", { ascending: false }).limit(10)),
    quiet(admin.from("live_streams").select("id, title, status").eq("host_id", userId).neq("status", "ended").order("created_at", { ascending: false }).limit(5)),
    quiet(admin.from("service_listings").select("id, title, specialty, created_at").eq("seller_id", userId).eq("status", "active").limit(10)),
    quiet(admin.from("grid_groups").select("id, name, member_count").eq("owner_id", userId).limit(10)),
    admin.from("profiles").select("full_name, username, role, genre, city, avatar_url, cover_image").eq("id", userId).maybeSingle(),
    quiet(admin.from("boosts").select("*").eq("owner_id", userId).in("status", ["active", "cancelled"]).not("starts_at", "is", null).order("starts_at", { ascending: false }).limit(20)),
    count(admin.from("profiles").select("id", { count: "exact", head: true })),
    count(admin.from("profile_views").select("id", { count: "exact", head: true }).eq("viewed_id", userId).gte("viewed_at", week)),
    count(admin.from("follows").select("id", { count: "exact", head: true }).eq("target_id", userId).gte("created_at", week)),
  ]);
  const live = boosts.filter((b) => b.status === "active" && String(b.ends_at) > nowIso) as unknown as BoostRow[];
  const done = boosts.filter((b) => !(b.status === "active" && String(b.ends_at) > nowIso)).slice(0, 6) as unknown as BoostRow[];
  const promotedUntil = new Map(live.map((b) => [`${b.kind}:${b.ref_id}`, b.ends_at as string]));
  const until = (k: string, id: string) => promotedUntil.get(`${k}:${id}`) ?? null;

  // Likes on recent posts, to spot one that's doing better than usual.
  const postIds = posts.map((p) => p.id as string);
  const likeRows = postIds.length ? await quiet(admin.from("post_likes").select("post_id").in("post_id", postIds)) : [];
  const likes = new Map<string, number>();
  for (const l of likeRows) likes.set(l.post_id as string, (likes.get(l.post_id as string) ?? 0) + 1);
  const older = posts.slice(1).map((p) => likes.get(p.id as string) ?? 0);
  const usualLikes = older.length ? older.reduce((a, b) => a + b, 0) / older.length : 0;

  const p = profile.data as Row | null;
  const name = p?.full_name && !String(p.full_name).includes("@") ? String(p.full_name) : String(p?.username ?? "Your profile");
  const publicPosts = posts.filter((x) => isPublicNow(x));
  const items = [
    { kind: "profile" as PromoKind, id: userId, title: name, sub: "Your profile", promotedUntil: until("profile", userId) },
    ...lives.map((l) => ({ kind: "live" as PromoKind, id: l.id as string, title: String(l.title), sub: l.status === "live" ? "Live now" : "Scheduled live", promotedUntil: until("live", l.id as string) })),
    ...listings.map((l) => ({ kind: "listing" as PromoKind, id: l.id as string, title: String(l.title), sub: `Marketplace · ${pounds(Number(l.price_pence))}`, promotedUntil: until("listing", l.id as string) })),
    ...services.map((s) => ({ kind: "service" as PromoKind, id: s.id as string, title: String(s.title), sub: `Service · ${s.specialty ?? ""}`, promotedUntil: until("service", s.id as string) })),
    ...groups.map((g) => ({ kind: "group" as PromoKind, id: g.id as string, title: String(g.name), sub: `Group · ${g.member_count ?? 0} members`, promotedUntil: until("group", g.id as string) })),
    ...publicPosts.map((x) => ({ kind: "post" as PromoKind, id: x.id as string, title: String(x.body ?? "").slice(0, 90) || "Photo / video post", sub: `Post · ${new Date(String(x.created_at)).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, promotedUntil: until("post", x.id as string) })),
  ];
  const cands: Candidate[] = [
    ...lives.map((l) => ({ kind: "live" as PromoKind, id: l.id as string, title: String(l.title), live: l.status === "live", promoted: !!until("live", l.id as string) })),
    ...publicPosts.slice(0, 3).map((x) => ({ kind: "post" as PromoKind, id: x.id as string, title: String(x.body ?? "").slice(0, 90) || "Your post", createdAt: String(x.created_at), likes: likes.get(x.id as string) ?? 0, usualLikes, promoted: !!until("post", x.id as string) })),
    ...listings.map((l) => ({ kind: "listing" as PromoKind, id: l.id as string, title: String(l.title), createdAt: String(l.created_at ?? ""), sales: Number(l.sales_count ?? 0), promoted: !!until("listing", l.id as string) })),
    { kind: "profile", id: userId, title: "Your profile", promoted: !!until("profile", userId) },
  ];
  const withInfo = async (b: BoostRow) => ({ ...(await itemInfo(b.kind, b.ref_id, userId)), id: b.id, kind: b.kind, refId: b.ref_id, plan: b.plan, amountPence: b.amount_pence, startsAt: b.starts_at, endsAt: b.ends_at, refundedPence: Number(b.refunded_pence ?? 0), endedReason: b.ended_reason ?? null, result: await outcome(b, now) });
  const [running, finished] = await Promise.all([Promise.all(live.map(withInfo)), Promise.all(done.map(withInfo))]);
  const boostViews = [...running, ...finished].filter((b) => (b.endsAt ?? "") > week).reduce((t, b) => t + b.result.views, 0);
  return {
    me: { id: userId, name, username: (p?.username as string) ?? null, line: [p?.role, p?.genre, p?.city].filter(Boolean).join(" · "), avatar: (p?.avatar_url as string) ?? null, cover: (p?.cover_image as string) ?? null },
    reach: { profileViews, newFollowers, boostViews },
    members,
    items,
    suggestions: suggest(cands, now.getTime()),
    running,
    finished,
  };
}

/** The single best thing to boost right now (for the Home and Network cards). */
export async function topSuggestion(userId: string) {
  const d = await hubData(userId);
  return d.suggestions[0] ?? null;
}

/** Refunds the unused whole days when a boosted item was removed, sold out or ended early. */
export async function refundRemoved(now = new Date(), limit = 100) {
  const admin = createAdminClient();
  const live = await quiet(admin.from("boosts").select("*").eq("status", "active").gt("ends_at", now.toISOString()).limit(limit));
  let refunded = 0;
  for (const b of live as unknown as (BoostRow & { stripe_session_id: string | null })[]) {
    const info = await itemInfo(b.kind, b.ref_id, b.owner_id);
    if (!info.gone) continue;
    const pence = unusedDaysRefund(b, now);
    // Claim it first so two runs never refund twice.
    const { data: claimed } = await admin.from("boosts").update({ status: "cancelled", ends_at: now.toISOString(), ended_reason: "item_removed", refunded_pence: pence, refunded_at: pence ? now.toISOString() : null }).eq("id", b.id).eq("status", "active").select("id").maybeSingle();
    if (!claimed) continue;
    if (b.kind === "post") await admin.from("post_boosts").update({ ends_at: now.toISOString() }).eq("post_id", b.ref_id).eq("source", "paid").gt("ends_at", now.toISOString());
    if (pence > 0 && b.stripe_session_id) {
      try {
        const session = await stripe.checkout.sessions.retrieve(b.stripe_session_id);
        const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
        if (!pi) throw new Error("no payment");
        await stripe.refunds.create({ payment_intent: pi, amount: pence, reason: "requested_by_customer", metadata: { type: "boost_unused_days", boost_id: b.id } }, { idempotencyKey: `boost-unused-${b.id}` });
        refunded++;
      } catch (e) {
        console.error("[boost refund]", b.id, e instanceof Error ? e.message : e);
        await admin.from("boosts").update({ refunded_pence: 0, refunded_at: null, ended_reason: "item_removed_refund_failed" }).eq("id", b.id);
        continue;
      }
    }
    await notifyServer({
      userId: b.owner_id,
      type: "payment",
      title: pence > 0 ? `Boost stopped early: ${pounds(pence)} refunded` : "Boost stopped early",
      body: pence > 0 ? `“${info.title}” is no longer on GRID, so we refunded the unused whole days to your card.` : `“${info.title}” is no longer on GRID, so the boost has ended.`,
      href: "/boost",
    }).catch(() => undefined);
  }
  return refunded;
}

/** The results report when a boost ends: in the app, and by email unless they've turned payment emails off. */
export async function sendReports(now = new Date(), limit = 100) {
  const admin = createAdminClient();
  const ended = await quiet(admin.from("boosts").select("*").eq("status", "active").lte("ends_at", now.toISOString()).is("report_sent_at", null).limit(limit));
  let sent = 0;
  for (const b of ended as unknown as BoostRow[]) {
    const { data: claimed } = await admin.from("boosts").update({ report_sent_at: now.toISOString() }).eq("id", b.id).is("report_sent_at", null).select("id").maybeSingle();
    if (!claimed) continue;
    const [r, info] = await Promise.all([outcome(b, now), itemInfo(b.kind, b.ref_id, b.owner_id)]);
    const plan = PROMO_PLANS.find((x) => x.id === b.plan);
    const parts = [`${r.views.toLocaleString("en-GB")} views`, `${r.clicks} clicks`, `${r.followers} new followers${r.followersNote ? ` (${r.followersNote})` : ""}`, r.extra && r.extra.value ? `${r.extra.value} ${r.extra.label}` : null].filter(Boolean).join(" · ");
    await notifyServer({ userId: b.owner_id, type: "payment", title: `Boost finished: ${PROMO_KINDS[b.kind].label.toLowerCase()} “${info.title}”`, body: `${plan?.label ?? ""}, ${pounds(b.amount_pence)}. ${parts}. Boost it again in one click.`, href: `/boost?report=${b.id}` }).catch(() => undefined);
    sent++;
  }
  return sent;
}

/** Members who asked for GRID tips and offers (never sent otherwise). */
async function wantsOffers(userId: string) {
  const admin = createAdminClient();
  const { data: s, error } = await admin.from("notification_settings").select("prefs").eq("user_id", userId).maybeSingle();
  const saved = !error && s?.prefs && typeof s.prefs === "object" ? (s.prefs as Record<string, { app?: boolean }>).promo : undefined;
  if (saved && typeof saved.app === "boolean") return saved.app;
  const { data: old } = await admin.from("notification_preferences").select("promo").eq("user_id", userId).maybeSingle();
  return old?.promo === true;
}

/** "Your post has 2× your usual likes": at most once a week, only for members who want offers. */
export async function sendNudges(now = new Date(), limit = 200) {
  const admin = createAdminClient();
  const since = new Date(now.getTime() - 2 * DAY).toISOString();
  const recent = await quiet(admin.from("posts").select("*").gte("created_at", since).order("created_at", { ascending: false }).limit(limit));
  const byAuthor = new Map<string, Row>();
  for (const p of recent) if (!byAuthor.has(p.author_id as string) && isPublicNow(p)) byAuthor.set(p.author_id as string, p);
  let sent = 0;
  for (const [authorId, post] of byAuthor) {
    if (!(await wantsOffers(authorId))) continue;
    const { data: lastNudge } = await admin.from("notifications").select("id").eq("user_id", authorId).eq("type", "promo").like("href", "/boost%").gte("created_at", new Date(now.getTime() - 7 * DAY).toISOString()).limit(1).maybeSingle();
    if (lastNudge) continue;
    const { data: boosted } = await admin.from("boosts").select("id").eq("ref_id", post.id).eq("status", "active").gt("ends_at", now.toISOString()).limit(1).maybeSingle();
    if (boosted) continue;
    const prev = await quiet(admin.from("posts").select("id").eq("author_id", authorId).lt("created_at", post.created_at).order("created_at", { ascending: false }).limit(10));
    const ids = [post.id as string, ...prev.map((x) => x.id as string)];
    const likeRows = await quiet(admin.from("post_likes").select("post_id").in("post_id", ids));
    const n = (id: string) => likeRows.filter((l) => l.post_id === id).length;
    const mine = n(post.id as string);
    const usual = prev.length ? prev.reduce((t, x) => t + n(x.id as string), 0) / prev.length : 0;
    if (mine < 3 || usual <= 0 || mine < 2 * usual) continue;
    await notifyServer({ userId: authorId, type: "promo", title: `Your post has ${Math.floor(mine / usual)}× your usual likes`, body: "Boost it now to put it at the top of Home while it's doing well: £2.99 for 24 hours.", href: `/boost?kind=post&id=${post.id}` }).catch(() => undefined);
    sent++;
  }
  return sent;
}

export async function runBoostJobs(now = new Date()) {
  const refunds = await refundRemoved(now).catch((e) => (console.error("[boost] refunds:", e), 0));
  const reports = await sendReports(now).catch((e) => (console.error("[boost] reports:", e), 0));
  const nudges = await sendNudges(now).catch((e) => (console.error("[boost] nudges:", e), 0));
  return { refunds, reports, nudges };
}
