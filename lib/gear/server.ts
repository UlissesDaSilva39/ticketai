// Server-only helpers for GRID Marketplace: Gear.
import { createAdminClient } from "@/lib/supabase/admin";

/** Gear photos must be uploaded to GRID's own storage (no outside image links). */
export const photoPrefix = () => `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/storage/v1/object/public/post-media/`;

export const GEAR_COLUMNS =
  "id, seller_id, title, description, price_pence, original_price_pence, status, quantity, department, category, brand, model, year, condition, seller_type, accepts_offers, min_offer_pence, shipping_pence, collection, location, postcode_area, lat, lng, returns_days, includes, sales_count, created_at, updated_at";

export type GearRow = {
  id: string; seller_id: string; title: string; description: string | null; price_pence: number; original_price_pence: number | null; status: string; quantity: number;
  department: string; category: string; brand: string | null; model: string | null; year: number | null; condition: string; seller_type: string; accepts_offers: boolean;
  min_offer_pence: number | null; shipping_pence: number | null; collection: boolean; location: string | null; postcode_area: string | null; lat: number | null; lng: number | null;
  returns_days: number | null; includes: string | null; sales_count: number; created_at: string; updated_at: string | null;
};

export const sellerName = (p: { full_name: string | null; username: string | null } | null | undefined) => (p?.full_name && !p.full_name.includes("@") ? p.full_name : p?.username) || "GRID member";

/** One listing with its photos and seller, for the listing page. */
export async function loadGear(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const admin = createAdminClient();
  const { data: row } = await admin.from("marketplace_listings").select(GEAR_COLUMNS).eq("id", id).eq("kind", "gear").maybeSingle();
  if (!row || row.status === "deleted") return null;
  const g = row as unknown as GearRow;
  const [{ data: photos }, { data: seller }, { count: sales }] = await Promise.all([
    admin.from("marketplace_listing_photos").select("url").eq("listing_id", id).order("position"),
    admin.from("profiles").select("id, full_name, username, avatar_url, role, city, created_at").eq("id", g.seller_id).maybeSingle(),
    admin.from("marketplace_orders").select("id", { count: "exact", head: true }).eq("seller_id", g.seller_id).eq("status", "paid"),
  ]);
  return { gear: g, photos: (photos ?? []).map((p) => p.url as string), seller, sellerSales: sales ?? 0 };
}
