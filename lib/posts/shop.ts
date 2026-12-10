import { ticketAllIn, ticketOnSale } from "@/lib/fees";
import { withBuyerFee } from "@/lib/services/catalog";
import { SELLER_FEE_RATE, withSellerFee } from "@/lib/fees";
// Shop posts: an item a member already sells on GRID, shown as a product card in
// the feed. Every button goes to GRID's existing checkout for that item.
// Pure (unit-tested): the server loads the rows, this turns them into cards.

export const ITEM_KINDS = [
  { id: "listing", label: "Beats & packs", newHref: "/seller" },
  { id: "merch", label: "Merch", newHref: "/seller" },
  { id: "gear", label: "Gear", newHref: "/marketplace/gear/sell" },
  { id: "service", label: "Services", newHref: "/services/new" },
  { id: "licence", label: "Licences", newHref: "/licensing/new" },
  { id: "event", label: "Tickets", newHref: "/organizer/events/new" },
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number]["id"];
export const isItemKind = (v: unknown): v is ItemKind => ITEM_KINDS.some((k) => k.id === v);
/** How an item is stored on a post (merch and beats are both marketplace listings). */
export const storedKind = (k: ItemKind) => (k === "merch" ? "listing" : k);

export type LicencePrices = { creator: number | null; commercial: number | null; sync: number | null };
export type ShopItem = {
  kind: "listing" | "gear" | "service" | "licence" | "event" | "remix";
  id: string;
  sellerId: string;
  title: string;
  label: string;            // "Beat", "Sample pack", "Gear", "Service", "Licence", "Tickets"
  detail: string | null;    // e.g. "124 BPM", "Used · excellent · Manchester", "Delivery in 5 days"
  cover: string | null;
  pricePence: number | null;
  priceFrom: boolean;       // "From £60"
  free: boolean;
  proof: string | null;     // "12 sold", "4.9 ★ (31)", "8 licences"
  safe: string;             // what protects the buyer
  action: { label: string; href: string; checkout?: boolean };
  secondary: { label: string; href: string } | null;
  licence: LicencePrices | null;
  available: boolean;
};

export const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const LISTING_LABEL: Record<string, string> = { beat: "Beat", sample_pack: "Sample pack", merch: "Merch", service: "Digital service", gear: "Gear" };
const CONDITION: Record<string, string> = { brand_new: "Brand new", mint: "Mint", excellent: "Excellent", very_good: "Very good", good: "Good", fair: "Fair", poor: "Poor", for_parts: "For parts" };
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
type Row = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" ? v : v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** A marketplace listing (beat, sample pack, merch, digital service) or a gear listing.
 *  feeRate = the seller's GRID fee (lib/pricing/seller-fees); prices are shown with it included. */
export function listingItem(r: Row, feeRate: number = SELLER_FEE_RATE): ShopItem {
  const kind = String(r.kind);
  const isGear = kind === "gear";
  const price = num(r.price_pence) ?? 0;
  const sold = num(r.sales_count) ?? 0;
  const available = r.status === "active" && (!isGear || (num(r.quantity) ?? 1) > 0);
  if (isGear) {
    const bits = [r.condition ? CONDITION[String(r.condition)] ?? String(r.condition) : null, r.collection ? "Collection" : null, num(r.shipping_pence) ? `+ ${gbp(num(r.shipping_pence)!)} delivery` : num(r.shipping_pence) === 0 ? "Free delivery" : null].filter(Boolean);
    return {
      kind: "gear", id: String(r.id), sellerId: String(r.seller_id), title: String(r.title), label: "Gear", detail: bits.join(" · ") || null, cover: (r.cover_url as string) ?? null,
      pricePence: price, priceFrom: false, free: false, proof: sold ? `${sold} sold` : null, safe: "Payment held by GRID until you confirm it arrived",
      action: { label: "Buy now", href: `/marketplace/gear/${r.id}` }, secondary: r.accepts_offers ? { label: "Make an offer", href: `/marketplace/gear/${r.id}#offer` } : null, licence: null, available,
    };
  }
  // Beats, packs and merch: the buyer pays the price plus GRID's fee, so show them together.
  const allIn = withSellerFee(price, feeRate);
  return {
    kind: "listing", id: String(r.id), sellerId: String(r.seller_id), title: String(r.title), label: LISTING_LABEL[kind] ?? "Item", detail: r.pay_what_you_want ? `Pay what you want, from ${gbp(allIn)} incl. GRID fee` : null, cover: (r.cover_url as string) ?? null,
    pricePence: allIn, priceFrom: !!r.pay_what_you_want, free: false, proof: sold ? `${sold} sold` : null,
    safe: kind === "merch" ? "Includes GRID fee · secure checkout by Stripe" : "Includes GRID fee · instant download after payment",
    action: { label: "Buy now", href: `/marketplace?tab=digital`, checkout: true }, secondary: null, licence: null, available,
  };
}

/** A GRID Services listing: cheapest package as "From £X". */
export function serviceItem(r: Row): ShopItem {
  const pkgs = Array.isArray(r.packages) ? (r.packages as Row[]) : [];
  // Package prices as the buyer pays them: GRID's 5% service fee included.
  const prices = pkgs.map((p) => num(p.price_pence)).filter((n): n is number => n !== null && n > 0).map(withBuyerFee);
  const days = pkgs.map((p) => num(p.delivery_days)).filter((n): n is number => n !== null && n > 0);
  const rating = num(r.rating_avg) ?? 0, count = num(r.rating_count) ?? 0, done = num(r.orders_completed) ?? 0;
  return {
    kind: "service", id: String(r.id), sellerId: String(r.seller_id), title: String(r.title), label: "Service",
    detail: [r.specialty, days.length ? `delivery in ${Math.min(...days)} days` : null, r.mode === "remote" ? "Remote" : r.city].filter(Boolean).join(" · ") || null,
    cover: (r.cover_url as string) ?? null, pricePence: prices.length ? Math.min(...prices) : null, priceFrom: prices.length > 1, free: false,
    proof: count ? `${rating.toFixed(1)} ★ (${count})` : done ? `${plural(done, "order")} completed` : null,
    safe: "Includes GRID's service fee · payment held until you approve the work",
    action: { label: "Book", href: `/services/${r.id}` }, secondary: null, licence: null, available: r.status === "active",
  };
}

/** A track for licensing: the three licence prices. */
export function licenceItem(r: Row, feeRate: number = SELLER_FEE_RATE): ShopItem {
  // Licence prices as the buyer pays them: GRID's fee included.
  const fee = (p: number | null) => (p === null ? null : withSellerFee(p, feeRate));
  const licence: LicencePrices = { creator: fee(num(r.price_creator)), commercial: fee(num(r.price_commercial)), sync: fee(num(r.price_sync)) };
  const offered = Object.values(licence).filter((n): n is number => n !== null);
  const deals = num(r.deals_count) ?? 0;
  return {
    kind: "licence", id: String(r.id), sellerId: String(r.owner_id), title: String(r.track_title), label: "Licence",
    detail: [r.artist_name, r.genre].filter(Boolean).join(" · ") || null, cover: (r.cover_url as string) ?? null,
    pricePence: offered.length ? Math.min(...offered) : null, priceFrom: offered.length > 1, free: false,
    proof: deals ? `${plural(deals, "licence")} sold` : null, safe: "Includes GRID fee · signed licence agreement and files after payment",
    action: { label: "License now", href: `/licensing/deal/${r.id}` }, secondary: null, licence, available: r.status === "active" && offered.length > 0,
  };
}

/** An event: cheapest ticket ("From £X" or "Free"). Ticket prices are stored in pounds. */
export function eventItem(r: Row, now = Date.now()): ShopItem {
  const tiers = Array.isArray(r.ticket_types) ? (r.ticket_types as Row[]) : [];
  // Tickets on sale, as the buyer pays them: booking fee included.
  const prices = tiers.filter((t) => ticketOnSale(t)).map((t) => num(t.price)).filter((n): n is number => n !== null && n >= 0).map((p) => Math.round(ticketAllIn(p) * 100));
  const min = prices.length ? Math.min(...prices) : null;
  const start = r.start_date ? new Date(String(r.start_date)) : null;
  return {
    kind: "event", id: String(r.id), sellerId: String(r.organizer_id), title: String(r.title), label: "Tickets",
    detail: [start ? start.toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null, r.venue_name, r.venue_city].filter(Boolean).join(" · ") || null,
    cover: (r.hero_image as string) ?? null, pricePence: min, priceFrom: prices.length > 1 && min !== Math.max(...prices), free: min === 0 && prices.every((p) => p === 0),
    proof: null, safe: "Booking fee included · QR code at the door",
    action: { label: "Get tickets", href: `/event/${r.id}` }, secondary: null, licence: null,
    available: r.status === "published" && (!start || start.getTime() > now - 6 * 3600000),
  };
}

/** A track open for remixes: the stems price, BPM/key, split and how many remixes. */
export function remixItem(r: Row, c: { stems?: number; remixes?: number } = {}, feeRate: number = SELLER_FEE_RATE): ShopItem {
  // Stems as the buyer pays them: GRID's fee included.
  const price = withSellerFee(num(r.stems_price_pence) ?? 0, feeRate);
  const pct = num(r.artist_pct) ?? 50;
  const remixes = c.remixes ?? 0;
  return {
    kind: "remix", id: String(r.id), sellerId: String(r.owner_id), title: String(r.title), label: "Open for remixes",
    detail: [num(r.bpm) ? `${r.bpm} BPM` : null, r.song_key, c.stems ? plural(c.stems, "stem") : null].filter(Boolean).join(" · ") || null,
    cover: (r.cover_url as string) ?? null, pricePence: price, priceFrom: false, free: price === 0,
    proof: `Split ${pct}/${100 - pct}${remixes ? ` · ${plural(remixes, "remix", "remixes")}` : ""}`,
    safe: "GRID Remix Licence included · stems download after payment",
    action: { label: price ? `Buy stems · ${gbp(price)}` : "Get free stems", href: `/remix/track/${r.id}#get` },
    secondary: { label: "Remixes", href: `/remix/track/${r.id}` }, licence: null, available: r.status === "open",
  };
}

/** Which button the owner sees on their own item (no buying from yourself). */
export const ownerHref = (i: ShopItem) =>
  i.kind === "listing" ? "/seller" : i.kind === "gear" ? `/marketplace/gear/${i.id}` : i.kind === "service" ? `/services/${i.id}/edit` : i.kind === "licence" ? "/licensing?tab=mine" : i.kind === "remix" ? `/remix/track/${i.id}` : `/organizer/events/${i.id}`;
