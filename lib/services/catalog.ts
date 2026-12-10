// Plain module (safe in the browser): GRID Services categories, fees and rules.

export type ServiceCategory = "musician" | "engineer" | "dj";
export type ServiceMode = "remote" | "onsite" | "both";
export type Tier = "basic" | "standard" | "premium";
export type Cancellation = "flexible" | "moderate" | "strict";

export const CATEGORIES: Record<ServiceCategory, { label: string; plural: string; blurb: string; specialties: string[] }> = {
  musician: {
    label: "Session musician",
    plural: "Session musicians",
    blurb: "Players and singers for your record or your gig",
    specialties: ["Guitar", "Bass", "Drums", "Keys / Piano", "Vocals", "Backing vocals", "Strings", "Brass", "Woodwind", "Percussion", "Synths / Programming", "Other"],
  },
  engineer: {
    label: "Sound engineer",
    plural: "Sound engineers",
    blurb: "Mixing, mastering, recording and live sound",
    specialties: ["Mixing", "Mastering", "Mixing & mastering", "Recording", "Vocal editing / tuning", "Live sound", "Podcast / spoken audio", "Other"],
  },
  dj: {
    label: "DJ",
    plural: "DJs",
    blurb: "DJs for clubs, weddings, private and corporate events",
    specialties: ["Club night", "Wedding", "Private party", "Corporate event", "Festival", "Radio / Livestream", "Other"],
  },
};
export const isCategory = (v: unknown): v is ServiceCategory => typeof v === "string" && v in CATEGORIES;

export const SERVICE_GENRES = ["House", "Techno", "Drum & Bass", "Hip-Hop", "R&B", "Pop", "Afrobeats", "Rock", "Indie", "Jazz", "Soul / Funk", "Latin", "Classical", "Electronic", "Other"];

export type Package = {
  tier: Tier;
  name: string;
  price_pence: number;
  delivery_days: number; // remote jobs
  revisions: number; // remote jobs
  hours: number; // on-site bookings
  includes: string[];
};
export type Addon = { id: string; name: string; price_pence: number };

export const TIERS: { id: Tier; label: string }[] = [
  { id: "basic", label: "Basic" },
  { id: "standard", label: "Standard" },
  { id: "premium", label: "Premium" },
];

// Money rules
export const SELLER_FEE_RATE = 0.1; // 5% for Premium members (lib/fees sellerFeeRate)
export const BUYER_FEE_RATE = 0.05;
export const DEPOSIT_RATE = 0.3;
export const BALANCE_DUE_DAYS = 7; // on-site balance due this many days before the event
export const AUTO_RELEASE_DAYS = 3; // after delivery / the event, unless the buyer reports a problem
export const SELLER_CONFIRM_HOURS = 48; // on-site: seller can decline within this time for a full refund
export const MIN_PRICE_PENCE = 500;
export const MAX_PRICE_PENCE = 1_000_000;

export const buyerFee = (price: number) => Math.round(price * BUYER_FEE_RATE);
/** What the buyer pays for a package or add-on, GRID service fee included (prices are always shown this way). */
export const withBuyerFee = (price: number) => price + buyerFee(price);
/** GRID service fee for a booking: the fee of each part added up, so the prices shown always add up exactly. */
export const orderBuyerFee = (basePence: number, addons: { price_pence: number }[]) => buyerFee(basePence) + addons.reduce((s, a) => s + buyerFee(a.price_pence), 0);
export const gbp = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;

export const CANCELLATION: Record<Cancellation, { label: string; text: string; refundFraction: (daysBefore: number) => number }> = {
  flexible: {
    label: "Flexible",
    text: "Full refund up to 7 days before the event. 50% refund after that.",
    refundFraction: (d) => (d >= 7 ? 1 : 0.5),
  },
  moderate: {
    label: "Moderate",
    text: "Full refund up to 14 days before, 50% up to 7 days before, then no refund.",
    refundFraction: (d) => (d >= 14 ? 1 : d >= 7 ? 0.5 : 0),
  },
  strict: {
    label: "Strict",
    text: "50% refund up to 30 days before the event, then no refund.",
    refundFraction: (d) => (d >= 30 ? 0.5 : 0),
  },
};
export const isCancellation = (v: unknown): v is Cancellation => typeof v === "string" && v in CANCELLATION;

/** Status labels shown to people. */
export const ORDER_STATUS: Record<string, { label: string; tone: "amber" | "emerald" | "gray" | "red" | "blue" }> = {
  pending_payment: { label: "Waiting for payment", tone: "gray" },
  in_progress: { label: "In progress", tone: "blue" },
  delivered: { label: "Delivered: please review", tone: "amber" },
  revision: { label: "Revision requested", tone: "blue" },
  booked: { label: "Booked (deposit paid)", tone: "blue" },
  awaiting_balance: { label: "Balance due", tone: "amber" },
  performed: { label: "Gig done: please review", tone: "amber" },
  completed: { label: "Completed", tone: "emerald" },
  cancelled: { label: "Cancelled", tone: "gray" },
  disputed: { label: "Problem reported", tone: "red" },
  refunded: { label: "Refunded", tone: "gray" },
};

/** Masks emails and phone numbers in messages sent before an order exists (anti off-platform scams). */
export function maskContacts(text: string): { text: string; masked: boolean } {
  let masked = false;
  const out = text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, () => {
      masked = true;
      return "[email hidden until booked]";
    })
    .replace(/(?:\+?\d[\s().-]?){9,15}\d/g, () => {
      masked = true;
      return "[number hidden until booked]";
    });
  return { text: out, masked };
}
