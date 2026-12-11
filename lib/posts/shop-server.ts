// Server-only: items a member sells (for the post box), ownership checks, and
// product cards for the feed. Uses the server key; only public listing fields leave here.
import { createAdminClient } from "@/lib/supabase/admin";
import { eventItem, licenceItem, listingItem, remixItem, serviceItem, type ItemKind, type ShopItem } from "./shop";
import { ratingsFor } from "@/lib/reviews/server";
import { markSoldOut } from "@/lib/tickets/availability";
import { sellerFeeRates } from "@/lib/pricing/seller-fees";

export const LISTING_COLS = "id, seller_id, kind, title, price_pence, pay_what_you_want, cover_url, status, sales_count, condition, accepts_offers, shipping_pence, collection, quantity";
export const SERVICE_COLS = "id, seller_id, title, specialty, packages, mode, city, cover_url, status, rating_avg, rating_count, orders_completed";
const LICENCE_COLS = "id, owner_id, track_title, artist_name, genre, cover_url, price_creator, price_commercial, price_sync, deals_count, status";
const REMIX_COLS = "id, owner_id, title, bpm, song_key, cover_url, stems_price_pence, artist_pct, status";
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
  const rate = (await sellerFeeRates([userId])).get(userId); // prices shown with GRID's fee included
  for (const l of listings) {
    const i = listingItem(l, rate);
    if (!i.available) continue;
    (l.kind === "gear" ? out.gear : l.kind === "merch" ? out.merch : out.listing).push(i);
  }
  out.service = services.map(serviceItem).filter((i) => i.available);
  out.licence = licences.map((l) => licenceItem(l, rate)).filter((i) => i.available);
  out.event = events.map((e) => eventItem(e)).filter((i) => i.available);
  return out;
}

/** How many things each of these members sells right now (for the "Shop · 5" button). Cheap: ids only. */
export async function shopCounts(userIds: string[]): Promise<Record<string, number>> {
  const ids = [...new Set(userIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 100);
  const out: Record<string, number> = {};
  if (!ids.length) return out;
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const [listings, services, licences, events] = await Promise.all([
    quiet<Row>(admin.from("marketplace_listings").select("seller_id, quantity").in("seller_id", ids).eq("status", "active").limit(5000)),
    quiet<Row>(admin.from("service_listings").select("seller_id").in("seller_id", ids).eq("status", "active").limit(2000)),
    quiet<Row>(admin.from("licence_listings").select("owner_id").in("owner_id", ids).eq("status", "active").limit(2000)),
    quiet<Row>(admin.from("events").select("organizer_id").in("organizer_id", ids).eq("status", "published").gte("start_date", nowIso).limit(2000)),
  ]);
  const add = (id: unknown) => { if (typeof id === "string") out[id] = (out[id] ?? 0) + 1; };
  for (const l of listings) if (l.quantity === null || l.quantity === undefined || Number(l.quantity) > 0) add(l.seller_id);
  services.forEach((r) => add(r.seller_id));
  licences.forEach((r) => add(r.owner_id));
  events.forEach((r) => add(r.organizer_id));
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
  const ids = { listing: [...by("listing"), ...by("gear")], service: by("service"), licence: by("licence"), event: by("event"), remix: by("remix") };
  const [listings, services, licences, events, remixes, stems, subs] = await Promise.all([
    ids.listing.length ? quiet<Row>(admin.from("marketplace_listings").select(LISTING_COLS).in("id", ids.listing)) : Promise.resolve([]),
    ids.service.length ? quiet<Row>(admin.from("service_listings").select(SERVICE_COLS).in("id", ids.service)) : Promise.resolve([]),
    ids.licence.length ? quiet<Row>(admin.from("licence_listings").select(LICENCE_COLS).in("id", ids.licence)) : Promise.resolve([]),
    ids.event.length ? quiet<Row>(admin.from("events").select(EVENT_COLS).in("id", ids.event)) : Promise.resolve([]),
    ids.remix.length ? quiet<Row>(admin.from("remix_tracks").select(REMIX_COLS).in("id", ids.remix)) : Promise.resolve([]),
    ids.remix.length ? quiet<Row>(admin.from("remix_stems").select("track_id").in("track_id", ids.remix)) : Promise.resolve([]),
    ids.remix.length ? quiet<Row>(admin.from("remix_submissions").select("track_id").in("track_id", ids.remix).eq("status", "approved")) : Promise.resolve([]),
  ]);
  const map = new Map<string, ShopItem>();
  // Each seller's GRID fee, so prices are shown with it included (what the buyer actually pays).
  const rates = await sellerFeeRates([...listings.map((l) => l.seller_id as string), ...licences.map((l) => l.owner_id as string), ...remixes.map((r) => r.owner_id as string)]);
  const rateOf = (id: unknown) => rates.get(String(id));
  for (const l of listings) { const i = listingItem(l, rateOf(l.seller_id)); map.set(`${i.kind}:${i.id}`, i); }
  for (const s of services) { const i = serviceItem(s); map.set(`service:${i.id}`, i); }
  for (const l of licences) { const i = licenceItem(l, rateOf(l.owner_id)); map.set(`licence:${i.id}`, i); }
  await markSoldOut(events); // sold-out ticket types never set the "From" price
  for (const e of events) { const i = eventItem(e); map.set(`event:${i.id}`, i); }
  const count = (rows: Row[], id: unknown) => rows.filter((x) => x.track_id === id).length;
  for (const r of remixes) { const i = remixItem(r, { stems: count(stems, r.id), remixes: count(subs, r.id) }, rateOf(r.owner_id)); map.set(`remix:${i.id}`, i); }
  // Seller ratings from verified reviews on every card that sells something (services show their own).
  const rated = [...map.values()].filter((i) => i.kind !== "service" && i.kind !== "event");
  if (rated.length) {
    const ratings = await ratingsFor(rated.map((i) => i.sellerId)).catch(() => new Map());
    for (const i of rated) {
      const s = ratings.get(i.sellerId)?.seller;
      if (s?.count) i.proof = [`${s.avg.toFixed(1)} ★ (${s.count})`, i.proof].filter(Boolean).join(" · ");
    }
  }
  return map;
}
