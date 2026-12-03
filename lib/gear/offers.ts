// Offers on gear and "Alert me" saved searches. Pure rules, unit-tested.
import { CONDITIONS, departmentById, milesBetween, postcodeArea, conditionLabel } from "./catalog";

export const OFFER_HOURS = 48;          // seller has 48h to answer; buyer has 48h to pay once agreed
export const MAX_SAVED_SEARCHES = 10;

export type OfferRow = { status: string; amount_pence: number; counter_pence: number | null; agreed_pence: number | null; expires_at: string };

/** Checks a buyer's offer against the listing. */
export function checkOffer(amountPence: number, listing: { price_pence: number; accepts_offers: boolean; min_offer_pence: number | null }): { ok: true } | { ok: false; error: string; tooLow?: boolean } {
  if (!listing.accepts_offers) return { ok: false, error: "This seller isn't taking offers." };
  if (!Number.isFinite(amountPence) || amountPence < 100) return { ok: false, error: "Offer at least £1." };
  if (amountPence >= listing.price_pence) return { ok: false, error: "That's the full price: just buy it now." };
  if (amountPence < Math.round(listing.price_pence * 0.5)) return { ok: false, error: "Offers must be at least half the asking price." };
  if (listing.min_offer_pence && amountPence < listing.min_offer_pence) return { ok: false, error: "That's below what the seller will accept. Try a higher offer.", tooLow: true };
  return { ok: true };
}

export const isExpired = (o: OfferRow, now = Date.now()) => new Date(o.expires_at).getTime() <= now;

/** Status shown to people, taking expiry into account. */
export function offerStatus(o: OfferRow, now = Date.now()) {
  if (["pending", "countered", "accepted"].includes(o.status) && isExpired(o, now)) return "expired";
  return o.status;
}

/** What each side may do with an offer now. */
export function offerActions(o: OfferRow, role: "buyer" | "seller", now = Date.now()) {
  const s = offerStatus(o, now);
  if (role === "seller") return { accept: s === "pending", decline: s === "pending", counter: s === "pending" };
  return { accept_counter: s === "countered", withdraw: s === "pending" || s === "countered", pay: s === "accepted" };
}

export type SearchQuery = { dept?: string | null; cat?: string | null; q?: string | null; cond?: string[]; min?: number | null; max?: number | null; near?: string | null; nearLat?: number | null; nearLng?: number | null; radius?: number | null; shops?: boolean; offers?: boolean };

/** Cleans a saved search from the browser. */
export function cleanQuery(b: Record<string, unknown>): SearchQuery {
  const dept = departmentById(typeof b.dept === "string" ? b.dept : null);
  const cat = dept?.categories.find((c) => c.id === b.cat)?.id ?? null;
  const num = (v: unknown) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v))));
  return {
    dept: dept?.id ?? null,
    cat,
    q: typeof b.q === "string" ? b.q.replace(/[^\p{L}\p{N} .\-&']/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60) || null : null,
    cond: Array.isArray(b.cond) ? b.cond.filter((c): c is string => typeof c === "string" && CONDITIONS.some((x) => x.id === c)) : [],
    min: num(b.min),
    max: num(b.max),
    near: postcodeArea(b.near),
    radius: num(b.radius) ? Math.min(200, num(b.radius)!) : null,
    shops: b.shops === true,
    offers: b.offers === true,
  };
}

/** "DJ Gear › Turntables · “technics” · Mint, Excellent · £200–£900 · within 25 mi of E8" */
export function describeSearch(q: SearchQuery) {
  const d = departmentById(q.dept);
  const parts = [
    d ? `${d.label}${q.cat ? ` › ${d.categories.find((c) => c.id === q.cat)?.label}` : ""}` : "All gear",
    q.q ? `“${q.q}”` : null,
    q.cond?.length ? q.cond.map((c) => conditionLabel(c)).join(", ") : null,
    q.min || q.max ? `${q.min ? `£${q.min}` : "up to "}${q.min && q.max ? "–" : ""}${q.max ? `£${q.max}` : "+"}` : null,
    q.near ? `delivery or within ${q.radius ?? 25} mi of ${q.near}` : null,
    q.shops ? "shops" : null,
    q.offers ? "accepts offers" : null,
  ];
  return parts.filter(Boolean).join(" · ").slice(0, 160);
}

export type ListingForMatch = { department: string; category: string; title: string; brand: string | null; model: string | null; condition: string; price_pence: number; shipping_pence: number | null; collection: boolean; lat: number | null; lng: number | null; seller_type: string; accepts_offers: boolean };

/** Does a new listing match a saved search? */
export function matchesSearch(l: ListingForMatch, q: SearchQuery) {
  if (q.dept && l.department !== q.dept) return false;
  if (q.cat && l.category !== q.cat) return false;
  if (q.cond?.length && !q.cond.includes(l.condition)) return false;
  if (q.min && l.price_pence < q.min * 100) return false;
  if (q.max && l.price_pence > q.max * 100) return false;
  if (q.shops && l.seller_type !== "business") return false;
  if (q.offers && !l.accepts_offers) return false;
  if (q.q) {
    const hay = `${l.title} ${l.brand ?? ""} ${l.model ?? ""}`.toLowerCase();
    if (!q.q.toLowerCase().split(" ").every((w) => hay.includes(w))) return false;
  }
  if (q.near && q.nearLat != null && q.nearLng != null && l.shipping_pence === null) {
    if (!l.collection || l.lat == null || l.lng == null) return false;
    if (milesBetween({ lat: q.nearLat, lng: q.nearLng }, { lat: l.lat, lng: l.lng }) > (q.radius ?? 25)) return false;
  }
  return true;
}
