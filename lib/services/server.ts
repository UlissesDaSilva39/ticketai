// Server-only helpers for GRID Services.
import { createAdminClient } from "@/lib/supabase/admin";
import type { Package } from "./catalog";

export type SellerCard = { id: string; name: string; username: string | null; avatar: string | null; city: string | null };

export async function sellersById(ids: string[]): Promise<Map<string, SellerCard>> {
  if (!ids.length) return new Map();
  const { data } = await createAdminClient().from("profiles").select("id, full_name, username, avatar_url, city").in("id", [...new Set(ids)]);
  return new Map(
    (data ?? []).map((p) => [p.id, { id: p.id, name: (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username) || "GRID member", username: p.username, avatar: p.avatar_url, city: p.city }])
  );
}

export const fromPrice = (packages: Package[]) => Math.min(...packages.map((p) => p.price_pence));

/** Badges shown on listings (see Services phase C). */
export function badgesFor(l: { rating_avg: number | string; rating_count: number; orders_completed: number; created_at: string }) {
  const avg = Number(l.rating_avg);
  const out: string[] = [];
  if (avg >= 4.8 && l.rating_count >= 5 && l.orders_completed >= 10) out.push("Top Rated");
  else if (avg >= 4.8 && l.rating_count >= 2 && Date.now() - new Date(l.created_at).getTime() < 90 * 86400000) out.push("Rising Talent");
  return out;
}

export const LISTING_CARD_COLS = "id, seller_id, category, specialty, title, genres, mode, city, cover_url, packages, rating_avg, rating_count, orders_completed, created_at";
