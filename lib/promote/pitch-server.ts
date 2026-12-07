// Server-only: Promote your music (reviewer directory with real stats, pitch batches).
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { displayName } from "@/lib/display";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { promotedIds } from "@/lib/promote/server";
import { REPLY_DAYS } from "@/lib/submissions/catalog";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

export type ReviewerCard = {
  id: string; name: string; username: string | null; avatar: string | null; kind: string; headline: string; genres: string[];
  reach: number | null; linkUrl: string | null; pricePence: number; verified: boolean; featured: boolean;
  replyRate: number | null; avgDays: number | null; loveRate: number | null; answered: number;
};

/** Reply rate, average reply time and "Love it" rate per reviewer, from finished submissions. */
async function stats(ids: string[]) {
  const out = new Map<string, { replied: number; refunded: number; days: number; love: number }>();
  if (!ids.length) return out;
  const rows = await quiet(createAdminClient().from("submissions").select("reviewer_id, status, verdict, paid_at, replied_at").in("reviewer_id", ids).in("status", ["replied", "refunded"]).limit(5000));
  for (const r of rows) {
    const s = out.get(r.reviewer_id as string) ?? { replied: 0, refunded: 0, days: 0, love: 0 };
    if (r.status === "replied") {
      s.replied++;
      if (r.paid_at && r.replied_at) s.days += Math.max(0, (Date.parse(r.replied_at as string) - Date.parse(r.paid_at as string)) / 864e5);
      if (r.verdict === "love") s.love++;
    } else s.refunded++;
    out.set(r.reviewer_id as string, s);
  }
  return out;
}

export async function listReviewers(opts: { kind?: string; genre?: string; sort?: string; viewerId: string | null }): Promise<{ reviewers: ReviewerCard[]; totals: { count: number; replyRate: number | null; avgDays: number | null } }> {
  const admin = createAdminClient();
  let q = admin.from("reviewers").select("user_id, headline, genres, kind, reach, link_url, price_pence, verified, accepts_demos, active").eq("active", true).eq("accepts_demos", true).limit(200);
  if (opts.kind) q = q.eq("kind", opts.kind);
  if (opts.genre) q = q.contains("genres", [opts.genre]);
  const [rows, hidden, featuredIds] = await Promise.all([quiet(q), opts.viewerId ? hiddenUserIds(opts.viewerId) : Promise.resolve([] as string[]), promotedIds("profile")]);
  const list = rows.filter((r) => r.user_id !== opts.viewerId && !hidden.includes(r.user_id as string));
  const ids = list.map((r) => r.user_id as string);
  const [ppl, st] = await Promise.all([ids.length ? quiet(admin.from("profiles").select("id, full_name, username, avatar_url").in("id", ids)) : Promise.resolve([] as Row[]), stats(ids)]);
  const cards: ReviewerCard[] = list.map((r) => {
    const id = r.user_id as string;
    const p = ppl.find((x) => x.id === id);
    const s = st.get(id);
    const done = s ? s.replied + s.refunded : 0;
    return {
      id, name: p ? displayName(p) : "Reviewer", username: (p?.username as string) ?? null, avatar: (p?.avatar_url as string) ?? null,
      kind: (r.kind as string) ?? "curator", headline: r.headline as string, genres: (r.genres as string[]) ?? [], reach: (r.reach as number) ?? null,
      linkUrl: (r.link_url as string) ?? null, pricePence: Number(r.price_pence) || 199, verified: !!r.verified, featured: featuredIds.includes(id),
      replyRate: done ? Math.round((s!.replied / done) * 100) : null, avgDays: s?.replied ? Math.round((s.days / s.replied) * 10) / 10 : null,
      loveRate: s?.replied ? Math.round((s.love / s.replied) * 100) : null, answered: s?.replied ?? 0,
    };
  });
  const rank = (c: ReviewerCard) => (c.replyRate ?? 50) + (c.verified ? 15 : 0);
  cards.sort((a, b) => Number(b.featured) - Number(a.featured) || (
    opts.sort === "price" ? a.pricePence - b.pricePence : opts.sort === "reach" ? (b.reach ?? 0) - (a.reach ?? 0) : rank(b) - rank(a)));
  const all = await stats(ids);
  let rep = 0, fin = 0, days = 0;
  for (const s of all.values()) { rep += s.replied; fin += s.replied + s.refunded; days += s.days; }
  return { reviewers: cards, totals: { count: cards.length, replyRate: fin ? Math.round((rep / fin) * 100) : null, avgDays: rep ? Math.round((days / rep) * 10) / 10 : null } };
}

/** Marks every pitch in a batch paid once Stripe confirms it, and tells each reviewer. Safe to call twice. */
export async function fulfilPitchBatch(session: Stripe.Checkout.Session): Promise<{ batchId: string | null; paid: boolean }> {
  const batchId = session.metadata?.batch_id ?? null;
  if (session.metadata?.type !== "pitch_batch" || !batchId) return { batchId: null, paid: false };
  if (session.payment_status !== "paid") return { batchId, paid: false };
  const admin = createAdminClient();
  const now = new Date();
  const { data: claimed } = await admin.from("pitch_batches").update({ status: "paid", paid_at: now.toISOString() }).eq("id", batchId).eq("stripe_session_id", session.id).eq("status", "pending").select("id").maybeSingle();
  if (claimed) {
    const { data: subs } = await admin.from("submissions")
      .update({ status: "sent", paid_at: now.toISOString(), due_at: new Date(now.getTime() + REPLY_DAYS * 864e5).toISOString() })
      .eq("batch_id", batchId).eq("status", "pending_payment").select("id, reviewer_id, title");
    await Promise.all((subs ?? []).map((s) => notifyServer({ userId: s.reviewer_id as string, type: "messages", title: `New track to review: ${s.title ?? "a new track"}`, body: `Reply within ${REPLY_DAYS} days to earn your share.`, href: "/submit/inbox" }).catch(() => undefined)));
    return { batchId, paid: true };
  }
  const { data: b } = await admin.from("pitch_batches").select("status").eq("id", batchId).maybeSingle();
  return { batchId, paid: b?.status === "paid" };
}

export async function handlePitchBatchEvent(event: Stripe.Event): Promise<boolean> {
  const session = event.data.object as Stripe.Checkout.Session;
  if (session?.metadata?.type !== "pitch_batch") return false;
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") { await fulfilPitchBatch(session); return true; }
  if (event.type === "checkout.session.expired") {
    const admin = createAdminClient();
    const id = session.metadata.batch_id;
    if (id) {
      await admin.from("pitch_batches").update({ status: "cancelled" }).eq("id", id).eq("status", "pending");
      await admin.from("submissions").update({ status: "refunded" }).eq("batch_id", id).eq("status", "pending_payment");
    }
    return true;
  }
  return false;
}
