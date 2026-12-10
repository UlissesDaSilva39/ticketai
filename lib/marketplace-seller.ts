import { writerLicenceIncome } from "@/lib/writers/licensing";
import { writerMerchIncome } from "@/lib/writers/merch";
import { remixLicenceIncome } from "@/lib/remix/licensing";
import type { SupabaseClient } from "@supabase/supabase-js";
import { effectiveRelease, type HeldOrder } from "@/lib/gear/catalog";
import { frozenSales } from "@/lib/problems/frozen";

// Seller balance rules (server-only). Earnings clear HOLD_DAYS after payment
// (refund/chargeback buffer); requested and paid withdrawals are deducted.
export const HOLD_DAYS = 7;
export const MIN_PAYOUT_PENCE = 1000;
const DAY = 86_400_000;

export type SellerBalance = {
  totalPence: number;
  pendingPence: number;
  availablePence: number;
  nextClearAt: string | null;
  thisMonthPence: number;
  lastMonthPence: number;
  payouts: { id: string; amount_pence: number; status: string; created_at: string; paid_at: string | null }[];
  orders: { id: string; listing_id: string; amount_pence: number; paid_at: string | null; source?: IncomeSource }[];
  /** Lifetime earnings by where they came from. */
  bySource: Record<IncomeSource, number>;
};

export type IncomeSource = "marketplace" | "licensing" | "live" | "reviews" | "tips" | "backstage" | "services" | "remix" | "compose";

export async function sellerBalance(db: SupabaseClient, sellerId: string): Promise<SellerBalance> {
  const [{ data: ordersFull, error: ordersErr }, payoutsRes, licencesRes, giftsRes, repliesRes, tipsRes, backstageRes, servicesRes, sessionsRes, remixRes, partUsesRes, takesRes] = await Promise.all([
    db.from("marketplace_orders").select("id, listing_id, amount_pence, paid_at, status, held, delivery_method, shipped_at, received_at, release_at, released_at, problem_at, refunded_at").eq("seller_id", sellerId).eq("status", "paid"),
    db.from("marketplace_payouts").select("id, amount_pence, status, created_at, paid_at").eq("seller_id", sellerId).order("created_at", { ascending: false }),
    // Licence deals earn into the same balance (table may not exist yet: treat as none).
    db.from("licence_deals").select("id, listing_id, amount_pence, paid_at").eq("seller_id", sellerId).eq("status", "active"),
    // GRID LIVE gifts: the host's 70% share (table may not exist yet: treat as none).
    db.from("gift_sends").select("id, stream_id, host_earn_pence, created_at").eq("host_id", sellerId).eq("status", "active"),
    // Paid demos/priority messages the member answered (their 50% share).
    db.from("submissions").select("id, reviewer_earn_pence, replied_at").eq("reviewer_id", sellerId).eq("status", "replied"),
    // Coin tips on posts and profiles (creator's 70%).
    db.from("tip_sends").select("id, target_id, creator_earn_pence, created_at").eq("creator_id", sellerId).eq("status", "active"),
    // Backstage memberships (artist's 90% of each paid month).
    db.from("backstage_payments").select("id, artist_earn_pence, paid_at").eq("artist_id", sellerId),
    // GRID Services: released once the buyer approves (or it auto-releases).
    db.from("service_orders").select("id, seller_earn_pence, completed_at").eq("seller_id", sellerId).eq("released", true),
    // GRID Sessions: tickets, answered priority questions and played feedback slots (host's share).
    db.from("session_purchases").select("id, stream_id, host_earn_pence, settled_at").eq("host_id", sellerId).eq("status", "earned"),
    // GRID Remix: stems sold to remixers (artist's share after GRID's fee).
    db.from("remix_purchases").select("id, track_id, amount_pence, paid_at").eq("seller_id", sellerId).eq("status", "paid").gt("amount_pence", 0),
    // Compose Room: parts used from the library, and picked Parts wanted takes (composer's share after GRID's fee).
    db.from("compose_part_uses").select("id, listing_id, composer_earn_pence, paid_at").eq("composer_id", sellerId).eq("status", "paid"),
    db.from("compose_requests").select("id, composer_earn_pence, awarded_at").eq("composer_id", sellerId).eq("status", "awarded"),
  ]);
  // Sales with an open problem case stay out of the balance until the case ends (Problem centre).
  const frozen = await frozenSales(sellerId).catch(() => new Set<string>());
  // Before the gear migration has run the new columns don't exist yet: fall back to the old query.
  const ordersAll = ordersErr
    ? ((await db.from("marketplace_orders").select("id, listing_id, amount_pence, paid_at, status").eq("seller_id", sellerId).eq("status", "paid")).data ?? []).map((o) => ({ ...o, held: false }))
    : ordersFull;
  const orders = (ordersAll ?? []).filter((o) => !frozen.has(o.id as string));
  const extra = [
    ...(repliesRes.error ? [] : (repliesRes.data ?? []).map((r) => ({ id: r.id, listing_id: "submission", amount_pence: r.reviewer_earn_pence, paid_at: r.replied_at, source: "reviews" as const }))),
    ...(tipsRes.error ? [] : (tipsRes.data ?? []).map((t) => ({ id: t.id, listing_id: t.target_id, amount_pence: t.creator_earn_pence, paid_at: t.created_at, source: "tips" as const }))),
    ...(servicesRes.error ? [] : (servicesRes.data ?? []).map((s) => ({ id: s.id, listing_id: "service", amount_pence: s.seller_earn_pence, paid_at: s.completed_at, source: "services" as const }))),
    ...(backstageRes.error ? [] : (backstageRes.data ?? []).map((b) => ({ id: b.id, listing_id: "backstage", amount_pence: b.artist_earn_pence, paid_at: b.paid_at, source: "backstage" as const }))),
    ...(sessionsRes.error ? [] : (sessionsRes.data ?? []).map((p) => ({ id: p.id, listing_id: p.stream_id, amount_pence: p.host_earn_pence, paid_at: p.settled_at, source: "live" as const }))),
    ...(remixRes.error ? [] : (remixRes.data ?? []).filter((p) => !frozen.has(p.id as string)).map((p) => ({ id: p.id, listing_id: p.track_id, amount_pence: p.amount_pence, paid_at: p.paid_at, source: "remix" as const }))),
    ...(partUsesRes.error ? [] : (partUsesRes.data ?? []).map((p) => ({ id: p.id, listing_id: p.listing_id, amount_pence: Number(p.composer_earn_pence) || 0, paid_at: p.paid_at, source: "compose" as const }))),
    ...(takesRes.error ? [] : (takesRes.data ?? []).map((p) => ({ id: p.id, listing_id: "wanted", amount_pence: Number(p.composer_earn_pence) || 0, paid_at: p.awarded_at, source: "compose" as const }))),
  ];
  // Writers Room songs: each licence sale is split between the writers on its signed split sheet.
  let licenceDeals = licencesRes.error ? [] : (licencesRes.data ?? []).filter((d) => !frozen.has(d.id as string));
  try {
    const wl = await writerLicenceIncome(db, sellerId, licenceDeals);
    if (wl) licenceDeals = [...wl.own, ...wl.extra];
    // Official remixes: each sale is split between the original artist and the remixer.
    const rl = await remixLicenceIncome(db, sellerId, licenceDeals);
    if (rl) licenceDeals = [...rl.own, ...rl.extra];
  } catch (e) {
    // Couldn't work out the splits right now: hold licence income back rather than over-pay.
    console.error("[sellerBalance] licence splits:", e instanceof Error ? e.message : e);
    licenceDeals = [];
  }
  // Merch linked to a Writers/Compose Room song with sharing on: split by the signed split sheet.
  let marketOrders = orders ?? [];
  let merchShares: { id: string; listing_id: string; amount_pence: number; paid_at: string | null }[] = [];
  try {
    const mi = await writerMerchIncome(db, sellerId, marketOrders.map((o) => ({ id: o.id, listing_id: o.listing_id, amount_pence: o.amount_pence, paid_at: o.paid_at ?? null })));
    if (mi) {
      const mine = new Map(mi.own.map((o) => [o.id, o.amount_pence]));
      marketOrders = marketOrders.filter((o) => mine.has(o.id)).map((o) => ({ ...o, amount_pence: mine.get(o.id)! }));
      merchShares = mi.extra;
    }
  } catch (e) {
    // Couldn't work out merch splits right now: hold marketplace income back rather than over-pay.
    console.error("[sellerBalance] merch splits:", e instanceof Error ? e.message : e);
    marketOrders = [];
  }
  const gifts = giftsRes.error
    ? []
    : (giftsRes.data ?? []).map((g) => ({ id: g.id, listing_id: g.stream_id, amount_pence: g.host_earn_pence, paid_at: g.created_at, source: "live" as const }));
  const paid = [
    // Gear payments are held until the buyer has the item: they only count once released.
    ...marketOrders
      .map((o) => ({ id: o.id, listing_id: o.listing_id, amount_pence: o.amount_pence, paid_at: effectiveRelease({ ...o, held: !!(o as { held?: boolean }).held } as HeldOrder), source: "marketplace" as const }))
      .filter((o) => o.paid_at !== null),
    ...merchShares.map((o) => ({ ...o, source: "marketplace" as const })),
    ...licenceDeals.map((o) => ({ ...o, source: "licensing" as const })),
    ...gifts,
    ...extra,
  ];
  const bySource: Record<IncomeSource, number> = { marketplace: 0, licensing: 0, live: 0, reviews: 0, tips: 0, backstage: 0, services: 0, remix: 0, compose: 0 };
  for (const o of paid) bySource[o.source] += o.amount_pence;
  const payouts = payoutsRes.error ? [] : payoutsRes.data ?? [];

  const now = Date.now();
  const clearsAt = (o: { paid_at: string | null }) => (o.paid_at ? new Date(o.paid_at).getTime() : now) + HOLD_DAYS * DAY;
  const totalPence = paid.reduce((s, o) => s + o.amount_pence, 0);
  const pending = paid.filter((o) => clearsAt(o) > now);
  const pendingPence = pending.reduce((s, o) => s + o.amount_pence, 0);
  const withdrawn = payouts.filter((p) => p.status !== "rejected").reduce((s, p) => s + p.amount_pence, 0);
  const nextClear = pending.length ? Math.min(...pending.map(clearsAt)) : null;

  const d = new Date();
  const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const lastMonthStart = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
  const at = (o: { paid_at: string | null }) => (o.paid_at ? new Date(o.paid_at).getTime() : 0);

  return {
    totalPence,
    pendingPence,
    availablePence: Math.max(0, totalPence - pendingPence - withdrawn),
    nextClearAt: nextClear ? new Date(nextClear).toISOString() : null,
    thisMonthPence: paid.filter((o) => at(o) >= monthStart).reduce((s, o) => s + o.amount_pence, 0),
    lastMonthPence: paid.filter((o) => at(o) >= lastMonthStart && at(o) < monthStart).reduce((s, o) => s + o.amount_pence, 0),
    payouts,
    orders: paid,
    bySource,
  };
}
