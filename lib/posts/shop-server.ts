// Server-only: items a member sells (for the post box), ownership checks, and
// product cards for the feed. Uses the server key; only public listing fields leave here.
import { createAdminClient } from "@/lib/supabase/admin";
import { eventItem, licenceItem, listingItem, serviceItem, type ItemKind, type ShopItem } from "./shop";

export const LISTING_COLS = "id, seller_id, kind, title, price_pence, pay_what_you_want, cover_url, status, sales_count, condition, accepts_offers, shipping_pence, collection, quantity";
export const SERVICE_COLS = "id, seller_id, title, specialty, packages, mode, city, cover_url, status, rating_avg, rating_count, orders_completed";
const LICENCE_COLS = "id, owner_id, track_title, artist_name, genre, cover_url, price_creator, price_commercial, price_sync, deals_count, status";
const EVENT_COLS = "id, organizer_id, title, start_date, venue_name, venue_city, hero_image, ticket_types, status";

const quiet = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
type Row = Record<string, unknown>;

/** Everything this member can put in a Sell post, by picker tab. */
export async function mySellables(userId: string) {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const [listings, services, licences, events] = await Promise.all([
    quiet<Row>(admin.from("marketplace_listings").select(LISTING_COLS).eq("seller_id", userId).eq("status", "active").order("created_at", { ascending: false }).limit(100)),
    quiet<Row>(admin.from("service_listings").select(SERVICE_COLS).eq("seller_id", userId).eq("status", "active").limit(50)),
    quiet<Row>(admin.from("licence_listings").select(LICENCE_COLS).eq("owner_id", userId).eq("status", "active").limit(50)),
    quiet<Row>(admin.from("events").select(EVENT_COLS).eq("organizer_id", userId).eq("status", "published").gte("start_date", nowIso).order("start_date").limit(50)),
  ]);
  const out: Record<ItemKind, ShopItem[]> = { listing: [], merch: [], gear: [], service: [], licence: [], event: [] };
  for (const l of listings) {
    const i = listingItem(l);
    if (!i.available) continue;
    (l.kind === "gear" ? out.gear : l.kind === "merch" ? out.merch : out.listing).push(i);
  }
  out.service = services.map(serviceItem).filter((i) => i.available);
  out.licence = licences.map(licenceItem).filter((i) => i.available);
  out.event = events.map((e) => eventItem(e)).filter((i) => i.available);
  return out;
}

/** The item, if this member sells it and it can be bought right now. */
export async function ownedItem(userId: string, kind: string, id: string): Promise<ShopItem | null> {
  const items = await loadItems([{ kind, id }]);
  const i = items.get(`${kind}:${id}`);
  return i && i.sellerId === userId && i.available ? i : null;
}

/** Product cards for posts: key "kind:id". */
export async function loadItems(refs: { kind: string; id: string }[]) {
  const by = (k: string) => [...new Set(refs.filter((r) => r.kind === k && /^[0-9a-f-]{36}$/i.test(r.id)).map((r) => r.id))];
  const admin = createAdminClient();
  const ids = { listing: [...by("listing"), ...by("gear")], service: by("service"), licence: by("licence"), event: by("event") };
  const [listings, services, licences, events] = await Promise.all([
    ids.listing.length ? quiet<Row>(admin.from("marketplace_listings").select(LISTING_COLS).in("id", ids.listing)) : Promise.resolve([]),
    ids.service.length ? quiet<Row>(admin.from("service_listings").select(SERVICE_COLS).in("id", ids.service)) : Promise.resolve([]),
    ids.licence.length ? quiet<Row>(admin.from("licence_listings").select(LICENCE_COLS).in("id", ids.licence)) : Promise.resolve([]),
    ids.event.length ? quiet<Row>(admin.from("events").select(EVENT_COLS).in("id", ids.event)) : Promise.resolve([]),
  ]);
  const map = new Map<string, ShopItem>();
  for (const l of listings) { const i = listingItem(l); map.set(`${i.kind}:${i.id}`, i); }
  for (const s of services) { const i = serviceItem(s); map.set(`service:${i.id}`, i); }
  for (const l of licences) { const i = licenceItem(l); map.set(`licence:${i.id}`, i); }
  for (const e of events) { const i = eventItem(e); map.set(`event:${i.id}`, i); }
  return map;
}

/** Items already on GRID that fit a Wanted post: right kind, in budget, not the poster's own. */
export async function matchesForWanted(w: { author_id: string; wanted_kind: string; wanted_licence?: string | null; wanted_budget_pence?: number | null }, limit = 3): Promise<ShopItem[]> {
  const admin = createAdminClient();
  const budget = w.wanted_budget_pence ?? null;
  if (w.wanted_kind === "licence") {
    const col = w.wanted_licence === "creator" ? "price_creator" : w.wanted_licence === "sync" ? "price_sync" : w.wanted_licence === "commercial" ? "price_commercial" : null;
    let q = admin.from("licence_listings").select(LICENCE_COLS).eq("status", "active").neq("owner_id", w.author_id).order("deals_count", { ascending: false }).limit(20);
    if (col) q = q.not(col, "is", null);
    if (col && budget) q = q.lte(col, budget);
    return (await quiet<Row>(q)).map(licenceItem).filter((i) => i.available && (!budget || col || (i.pricePence ?? 0) <= budget)).slice(0, limit);
  }
  if (w.wanted_kind === "service") {
    const rows = await quiet<Row>(admin.from("service_listings").select(SERVICE_COLS).eq("status", "active").neq("seller_id", w.author_id).order("rating_avg", { ascending: false }).limit(30));
    return rows.map(serviceItem).filter((i) => i.available && (!budget || (i.pricePence ?? Infinity) <= budget)).slice(0, limit);
  }
  let q = admin.from("marketplace_listings").select(LISTING_COLS).eq("status", "active").eq("kind", w.wanted_kind).neq("seller_id", w.author_id).order("sales_count", { ascending: false }).limit(20);
  if (budget) q = q.lte("price_pence", budget);
  return (await quiet<Row>(q)).map(listingItem).filter((i) => i.available).slice(0, limit);
}
