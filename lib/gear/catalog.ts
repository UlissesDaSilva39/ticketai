import { misleadingPriceClaim } from "@/lib/pricing/claims";
// GRID Marketplace: Gear. Sections, conditions, validation and the money and
// release rules. Pure (browser + server), unit-tested.

export type Category = { id: string; label: string };
export type Department = { id: string; label: string; emoji: string; categories: Category[] };

const c = (label: string): Category => ({ id: label.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), label });

export const DEPARTMENTS: Department[] = [
  { id: "guitars", label: "Guitars & Bass", emoji: "🎸", categories: ["Electric guitars", "Acoustic guitars", "Bass guitars", "Classical guitars", "Ukuleles & mandolins", "Guitar parts"].map(c) },
  { id: "keys", label: "Keys & Synths", emoji: "🎹", categories: ["Synthesisers", "Digital pianos", "Stage pianos", "MIDI keyboards & controllers", "Drum machines & grooveboxes", "Organs", "Eurorack & modular"].map(c) },
  { id: "drums", label: "Drums & Percussion", emoji: "🥁", categories: ["Acoustic drum kits", "Electronic drum kits", "Snares", "Cymbals", "Hardware & pedals", "Hand percussion"].map(c) },
  { id: "dj", label: "DJ Gear", emoji: "🎧", categories: ["Media players (CDJs)", "Turntables", "DJ mixers", "DJ controllers", "Headphones", "Needles & cartridges"].map(c) },
  { id: "studio", label: "Studio & Recording", emoji: "🎙️", categories: ["Microphones", "Audio interfaces", "Studio monitors", "Mixing desks & consoles", "Outboard & preamps", "Acoustic treatment", "Software & plug-in licences"].map(c) },
  { id: "live", label: "Live Sound & PA", emoji: "🔊", categories: ["PA speakers", "Subwoofers", "Live mixers", "Power amplifiers", "Stage monitors & in-ears", "Wireless systems", "Stage boxes & snakes"].map(c) },
  { id: "lighting", label: "Stage Lighting", emoji: "💡", categories: ["Moving heads", "LED pars & wash", "Lasers", "Smoke, haze & effects", "DMX controllers", "Trusses & stands"].map(c) },
  { id: "amps", label: "Amps & Effects", emoji: "🎛️", categories: ["Guitar amps", "Bass amps", "Effects pedals", "Multi-effects", "Cabinets", "Keyboard amps"].map(c) },
  { id: "band", label: "Orchestral & Band", emoji: "🎺", categories: ["Brass", "Woodwind", "Violins, violas & cellos", "Double basses", "Harps", "Folk & world instruments"].map(c) },
  { id: "accessories", label: "Cases, Cables & Stands", emoji: "🧰", categories: ["Flight cases & bags", "Cables", "Stands", "Power & distribution", "Strings & sticks", "Spare parts"].map(c) },
];

export const departmentById = (id: string | null | undefined) => DEPARTMENTS.find((d) => d.id === id) ?? null;
export const categoryLabel = (dept: string | null | undefined, cat: string | null | undefined) => departmentById(dept)?.categories.find((x) => x.id === cat)?.label ?? null;

export const CONDITIONS = [
  { id: "brand_new", label: "Brand new", detail: "New and unused, in the original packaging." },
  { id: "mint", label: "Mint", detail: "Like new: no marks, works perfectly." },
  { id: "excellent", label: "Excellent", detail: "Hardly any marks, works perfectly." },
  { id: "very_good", label: "Very good", detail: "Some light marks or wear; works perfectly." },
  { id: "good", label: "Good", detail: "Clear signs of use; works properly." },
  { id: "fair", label: "Fair", detail: "Heavy wear or small faults, described in the listing." },
  { id: "for_parts", label: "For parts / not working", detail: "Doesn't work properly. Sold as seen for repair or parts." },
] as const;
export type ConditionId = (typeof CONDITIONS)[number]["id"];
export const conditionLabel = (id: string | null | undefined) => CONDITIONS.find((x) => x.id === id)?.label ?? null;

export const MIN_GEAR_PENCE = 100;
export const MAX_GEAR_PENCE = 5_000_000; // £50,000
export const MAX_SHIPPING_PENCE = 50_000;
export const MAX_PHOTOS = 10;

/** UK outward postcode ("E8", "SW1A", "M1") from a full or partial postcode. */
export function postcodeArea(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim();
  const full = s.match(/^([A-Z]{1,2}[0-9][0-9A-Z]?)\s*[0-9][A-Z]{2}$/);
  if (full) return full[1];
  const out = s.replace(/\s+/g, "").match(/^[A-Z]{1,2}[0-9][0-9A-Z]?$/);
  return out ? out[0] : null;
}

/** Miles between two points. */
export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type GearInput = {
  title: string; description: string | null; department: string; category: string; brand: string | null; model: string | null; year: number | null;
  condition: ConditionId; price_pence: number; quantity: number; accepts_offers: boolean; min_offer_pence: number | null;
  shipping_pence: number | null; collection: boolean; location: string | null; postcode_area: string | null; seller_type: "private" | "business";
  returns_days: number | null; includes: string | null; photos: string[];
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "");
const pence = (v: unknown) => (v === null || v === undefined || v === "" ? null : Math.round(Number(v)));

/** Checks a gear listing from the sell form. `photoPrefix` is GRID's own storage URL. */
export function validateGear(b: Record<string, unknown>, photoPrefix: string): { ok: true; value: GearInput } | { ok: false; error: string } {
  const title = str(b.title, 120);
  if (title.length < 3) return { ok: false, error: "Give it a title (at least 3 characters), e.g. “Pioneer DJ CDJ-3000”." };
  const dept = departmentById(str(b.department, 40));
  if (!dept) return { ok: false, error: "Choose a section." };
  const category = str(b.category, 60);
  if (!dept.categories.some((x) => x.id === category)) return { ok: false, error: "Choose a type." };
  const condition = str(b.condition, 20) as ConditionId;
  if (!CONDITIONS.some((x) => x.id === condition)) return { ok: false, error: "Choose the condition." };
  const price = pence(b.price_pence);
  if (price === null || !Number.isFinite(price) || price < MIN_GEAR_PENCE || price > MAX_GEAR_PENCE) return { ok: false, error: "Price must be between £1 and £50,000." };
  const yearRaw = b.year === "" || b.year == null ? null : Math.round(Number(b.year));
  if (yearRaw !== null && (!Number.isFinite(yearRaw) || yearRaw < 1900 || yearRaw > new Date().getFullYear() + 1)) return { ok: false, error: "Check the year." };
  const qty = b.quantity == null || b.quantity === "" ? 1 : Math.round(Number(b.quantity));
  if (!Number.isFinite(qty) || qty < 1 || qty > 999) return { ok: false, error: "Quantity must be 1–999." };
  const accepts = b.accepts_offers === true;
  const minOffer = accepts ? pence(b.min_offer_pence) : null;
  if (minOffer !== null && (!Number.isFinite(minOffer) || minOffer < MIN_GEAR_PENCE || minOffer >= price)) return { ok: false, error: "The lowest offer must be less than your price." };
  const ship = b.delivery === true ? pence(b.shipping_pence) ?? 0 : null;
  if (ship !== null && (!Number.isFinite(ship) || ship < 0 || ship > MAX_SHIPPING_PENCE)) return { ok: false, error: "Delivery must cost £0–£500." };
  const collection = b.collection === true;
  if (ship === null && !collection) return { ok: false, error: "Offer delivery, collection or both." };
  const area = postcodeArea(b.postcode);
  if (collection && !area) return { ok: false, error: "Add the postcode area for collection (e.g. E8 or M1)." };
  const sellerType = b.seller_type === "business" ? "business" : "private";
  const returnsRaw = b.returns_days === "" || b.returns_days == null ? null : Math.round(Number(b.returns_days));
  const returns = sellerType === "business" ? Math.max(14, returnsRaw ?? 14) : returnsRaw && returnsRaw > 0 ? Math.min(90, returnsRaw) : null;
  if (returns !== null && returns > 90) return { ok: false, error: "Returns can be up to 90 days." };
  const photos = (Array.isArray(b.photos) ? b.photos : []).filter((u): u is string => typeof u === "string" && u.startsWith(photoPrefix) && u.length <= 600 && !u.includes("..")).slice(0, MAX_PHOTOS);
  if (photos.length === 0) return { ok: false, error: "Add at least one photo of the actual item." };
  // No advertised price lower than the real price.
  const claim = misleadingPriceClaim([title, str(b.description, 2000)], price);
  if (claim) return { ok: false, error: claim };
  return {
    ok: true,
    value: {
      title, description: str(b.description, 2000) || null, department: dept.id, category, brand: str(b.brand, 60) || null, model: str(b.model, 80) || null, year: yearRaw,
      condition, price_pence: price, quantity: qty, accepts_offers: accepts, min_offer_pence: minOffer, shipping_pence: ship, collection,
      location: str(b.location, 80) || null, postcode_area: area, seller_type: sellerType, returns_days: returns, includes: str(b.includes, 300) || null, photos,
    },
  };
}

/** What each side pays and gets. Gear: the buyer pays the price (+ delivery); the seller pays GRID's fee. */
export function gearMoney(pricePence: number, shippingPence: number, feeRate: number) {
  const fee = Math.round(pricePence * feeRate);
  return { buyerPays: pricePence + shippingPence, fee, sellerGets: pricePence - fee + shippingPence };
}

// Release rules for the held payment.
export const RELEASE_AFTER_SHIPPED_DAYS = 10; // allows for delivery + 3 days to check it
export const RELEASE_AFTER_COLLECTED_DAYS = 3;
export const BUYER_CANCEL_IF_NOT_SENT_DAYS = 7;
const DAY = 86_400_000;

export type HeldOrder = {
  status: string; held: boolean; delivery_method: string | null; paid_at: string | null; shipped_at: string | null; received_at: string | null;
  release_at: string | null; released_at: string | null; problem_at: string | null; refunded_at: string | null;
};

/** When the seller's money counts as released (null = still held). */
export function effectiveRelease(o: HeldOrder, now = Date.now()): string | null {
  if (!o.held) return o.paid_at;
  if (o.released_at) return o.released_at;
  if (o.problem_at || o.refunded_at || o.status !== "paid") return null;
  if (o.release_at && new Date(o.release_at).getTime() <= now) return o.release_at;
  return null;
}

/** What buyer and seller can do next on a held gear order. */
export function orderActions(o: HeldOrder, role: "buyer" | "seller", now = Date.now()) {
  const open = o.status === "paid" && o.held && !effectiveRelease(o, now) && !o.problem_at && !o.refunded_at;
  const sent = !!o.shipped_at;
  const paidAgo = o.paid_at ? now - new Date(o.paid_at).getTime() : 0;
  if (role === "seller") return { ship: open && o.delivery_method === "delivery" && !sent, collected: open && o.delivery_method === "collection" && !sent };
  return {
    received: open && (sent || o.delivery_method === "collection"),
    report: open,
    cancel: open && !sent && paidAgo >= BUYER_CANCEL_IF_NOT_SENT_DAYS * DAY,
  };
}

export const releaseAtAfter = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * DAY).toISOString();

/** Plain-English status for a gear order. */
export function orderStage(o: HeldOrder, now = Date.now()): string {
  if (o.refunded_at || o.status === "refunded") return "Refunded";
  if (o.problem_at) return "Problem reported: GRID is reviewing";
  if (effectiveRelease(o, now)) return "Complete: payment released to the seller";
  if (o.received_at) return "Received";
  if (o.shipped_at) return o.delivery_method === "collection" ? "Collected: waiting for the buyer to confirm" : "Sent: on its way";
  return o.delivery_method === "collection" ? "Paid: arrange collection" : "Paid: waiting for the seller to send it";
}
