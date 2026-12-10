// Server-only: loads everything a GRID Link page shows.
import { createAdminClient } from "@/lib/supabase/admin";
import { PUBLIC_PROFILE_COLUMNS } from "@/lib/db/public-columns";
import { getEntitlements } from "@/lib/entitlements/server";
import { DEFAULT_PAGE, type LinkItem, type LinkPage } from "./core";
import { markSoldOut } from "@/lib/tickets/availability";
import { sellerFeeRates } from "@/lib/pricing/seller-fees";
import { SELLER_FEE_RATE, withSellerFee } from "@/lib/fees";

export type LinkProfile = {
  id: string; username: string; full_name: string | null; avatar_url: string | null; cover_image: string | null; bio: string | null; headline: string | null;
  genre: string | null; city: string | null; role: string | null; is_public: boolean | null;
  spotify: string | null; youtube: string | null; soundcloud: string | null; instagram: string | null; website: string | null;
};
export type LinkEvent = { id: string; title: string; start_date: string; venue_name: string | null; venue_city: string | null; ticket_types: { price?: number }[] | null };
export type LinkProduct = { id: string; kind: string; title: string; price_pence: number; cover_url: string | null };

export const displayName = (p: Pick<LinkProfile, "full_name" | "username">) => (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username);

export async function loadLinkPage(username: string) {
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select(PUBLIC_PROFILE_COLUMNS).ilike("username", username).maybeSingle();
  if (!profile || profile.is_public === false) return null;
  const p = profile as unknown as LinkProfile;
  const [{ data: page }, { data: items }, ent] = await Promise.all([
    admin.from("link_pages").select("*").eq("user_id", p.id).maybeSingle(),
    admin.from("link_items").select("id, title, url, position, active").eq("user_id", p.id).eq("active", true).order("position").limit(50),
    getEntitlements(p.id).catch(() => null),
  ]);
  const settings = (page as LinkPage | null) ?? DEFAULT_PAGE(p.id);
  if (!settings.enabled) return null;
  const nowIso = new Date().toISOString();
  const [{ data: events }, { data: products }] = await Promise.all([
    settings.show_events
      ? admin.from("events").select("id, title, start_date, venue_name, venue_city, ticket_types").eq("organizer_id", p.id).eq("status", "published").gte("start_date", nowIso).order("start_date").limit(4)
      : Promise.resolve({ data: [] }),
    settings.show_products
      ? admin.from("marketplace_listings").select("id, kind, title, price_pence, cover_url").eq("seller_id", p.id).eq("status", "active").order("sales_count", { ascending: false }).limit(4)
      : Promise.resolve({ data: [] }),
  ]);
  if (events?.length) await markSoldOut(events); // sold-out ticket types never set the "From" price
  // Products are shown with GRID's fee included (gear has no buyer fee).
  const rate = products?.length ? (await sellerFeeRates([p.id])).get(p.id) : undefined;
  for (const x of (products ?? []) as { kind: string; price_pence: number }[]) if (x.kind !== "gear") x.price_pence = withSellerFee(Number(x.price_pence) || 0, rate ?? SELLER_FEE_RATE);
  return {
    profile: p,
    settings,
    items: (items ?? []) as LinkItem[],
    events: (events ?? []) as LinkEvent[],
    products: (products ?? []) as LinkProduct[],
    tier: ent?.tier ?? "free",
    canAi: !!ent?.features.link_ai,
    hideBadge: !!ent?.features.link_hide_badge,
  };
}
