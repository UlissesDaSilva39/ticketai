// Server-only helpers for GRID Services.
import { createAdminClient } from "@/lib/supabase/admin";
import type { Package } from "./catalog";
import { withBuyerFee } from "./catalog";

export type SellerCard = { id: string; name: string; username: string | null; avatar: string | null; city: string | null };

export async function sellersById(ids: string[]): Promise<Map<string, SellerCard>> {
  if (!ids.length) return new Map();
  const { data } = await createAdminClient().from("profiles").select("id, full_name, username, avatar_url, city").in("id", [...new Set(ids)]);
  return new Map(
    (data ?? []).map((p) => [p.id, { id: p.id, name: (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username) || "GRID member", username: p.username, avatar: p.avatar_url, city: p.city }])
  );
}

/** Cheapest package as the buyer pays it: GRID's 5% service fee included (no fees added at checkout). */
export const fromPrice = (packages: Package[]) => Math.min(...packages.map((p) => withBuyerFee(p.price_pence)));

/**
 * Badges shown on listings:
 * Top Rated: 4.8+ from 5+ reviews and 10+ completed jobs.
 * Rising Talent: 4.8+ from 2+ reviews on a listing less than 90 days old.
 * Fast Responder: answers quote requests in under 24 hours on average (3+ quotes).
 */
export function badgesFor(l: { rating_avg: number | string; rating_count: number; orders_completed: number; created_at: string }, responseHours?: number | null) {
  const avg = Number(l.rating_avg);
  const out: string[] = [];
  if (avg >= 4.8 && l.rating_count >= 5 && l.orders_completed >= 10) out.push("Top Rated");
  else if (avg >= 4.8 && l.rating_count >= 2 && Date.now() - new Date(l.created_at).getTime() < 90 * 86400000) out.push("Rising Talent");
  if (responseHours != null && responseHours < 24) out.push("Fast Responder");
  return out;
}

/** Average hours each seller takes to answer quote requests (only sellers with 3+ answered quotes). */
export async function responseHours(sellerIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!sellerIds.length) return out;
  const { data, error } = await createAdminClient().from("service_quotes").select("seller_id, created_at, offered_at").in("seller_id", [...new Set(sellerIds)]).not("offered_at", "is", null).order("created_at", { ascending: false }).limit(500);
  if (error) return out;
  const sums = new Map<string, { h: number; n: number }>();
  for (const q of data ?? []) {
    const s = sums.get(q.seller_id) ?? { h: 0, n: 0 };
    s.h += (new Date(q.offered_at).getTime() - new Date(q.created_at).getTime()) / 3600000;
    s.n++;
    sums.set(q.seller_id, s);
  }
  for (const [k, v] of sums) if (v.n >= 3) out.set(k, v.h / v.n);
  return out;
}

/** Recalculates a listing's star rating from its reviews. */
export async function recomputeRating(listingId: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("service_reviews").select("rating").eq("listing_id", listingId);
  const n = (data ?? []).length;
  const avg = n ? (data ?? []).reduce((s, r) => s + r.rating, 0) / n : 0;
  await admin.from("service_listings").update({ rating_avg: Math.round(avg * 100) / 100, rating_count: n }).eq("id", listingId);
}

export const LISTING_CARD_COLS = "id, seller_id, category, specialty, title, genres, mode, city, cover_url, packages, rating_avg, rating_count, orders_completed, created_at";
