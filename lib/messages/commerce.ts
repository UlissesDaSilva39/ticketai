// Messaging M1: GRID products inside conversations. Pure (unit-tested).

/** Someone is about to pay (or ask to be paid) outside GRID. Used for a gentle, protective tip. */
const OFF_PLATFORM = [
  /\bbank\s*transfer\b/i, /\bsort\s*code\b/i, /\baccount\s*(no|number)\b/i, /\biban\b/i,
  /\bpay\s*pal\b/i, /\bpaypal\.me\b/i, /\bvenmo\b/i, /\bcash\s*app\b/i, /\brevolut\b/i, /\bwise\.com\b/i, /\bmonzo\.me\b/i,
  /\b(pay|paid|send)\s+(you|me)\s+(directly|in\s+cash|cash)\b/i, /\b(outside|off)\s+(of\s+)?grid\b/i,
];
export const mentionsOffPlatformPayment = (text: string) => OFF_PLATFORM.some((r) => r.test(text));

export type ItemRef = { kind: "listing" | "gear" | "service" | "licence" | "event"; id: string };
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const LINKS: [RegExp, ItemRef["kind"]][] = [
  [new RegExp(`/services/(${UUID})(?![\\w/-])`, "gi"), "service"],
  [new RegExp(`/marketplace/gear/(${UUID})(?![\\w/-])`, "gi"), "gear"],
  [new RegExp(`/licensing/deal/(${UUID})(?![\\w/-])`, "gi"), "licence"],
  [new RegExp(`/events?/(${UUID})(?![\\w/-])`, "gi"), "event"],
  [new RegExp(`/marketplace\\?listing=(${UUID})(?![\\w-])`, "gi"), "listing"],
];

/** GRID items linked in a message (at most 3, no repeats), so the chat can show product cards. */
export function itemLinks(text: string): ItemRef[] {
  const out: ItemRef[] = [];
  for (const [re, kind] of LINKS) {
    for (const m of text.matchAll(re)) {
      const id = m[1].toLowerCase();
      if (!out.some((r) => r.kind === kind && r.id === id)) out.push({ kind, id });
    }
  }
  return out.slice(0, 3);
}

/** The link to share for an item (what "Share something you sell" puts in the message). */
export function shareLink(origin: string, i: { kind: string; id: string }): string {
  const path = i.kind === "service" ? `/services/${i.id}` : i.kind === "gear" ? `/marketplace/gear/${i.id}` : i.kind === "licence" ? `/licensing/deal/${i.id}` : i.kind === "event" ? `/events/${i.id}` : `/marketplace?listing=${i.id}`;
  return origin.replace(/\/$/, "") + path;
}

/** The weekly new-chats meter in the inbox. */
export function meter(a: { used: number; limit: number; tier: string }) {
  if (!Number.isFinite(a.limit)) return null; // Premium: unlimited, no meter
  const used = Math.min(a.used, a.limit);
  const left = Math.max(0, a.limit - a.used);
  return {
    pct: a.limit ? Math.round((used / a.limit) * 100) : 100,
    label: `${used} of ${a.limit} used`,
    left,
    upsell: a.tier === "free" ? "Go Pro for 30 a week, or Premium for unlimited." : "Go Premium for unlimited new chats.",
    full: left === 0,
  };
}

// ---------- M2: booking requests in chat (GRID Services quotes, payment held by GRID) ----------
const QUOTE = new RegExp(`[?&]quote=(${UUID})(?![\\w-])`, "gi");
/** Booking requests linked in a message (they show as a live booking card). */
export function quoteLinks(text: string): string[] {
  return [...new Set([...text.matchAll(QUOTE)].map((m) => m[1].toLowerCase()))].slice(0, 2);
}
/** The link a booking message carries (also opens the quote in the Services dashboard). */
export const bookingLink = (origin: string, quoteId: string) => `${origin.replace(/\/$/, "")}/services/dashboard?tab=quotes&quote=${quoteId}`;

export type DealStage = "requested" | "offered" | "awaiting_payment" | "paid" | "done" | "closed";
const ORDER_OPEN = ["in_progress", "delivered", "revision", "booked", "awaiting_balance", "performed", "disputed"];
/** Where a booking stands, from the quote and (once accepted) its order. */
export function dealStage(quoteStatus: string, orderStatus: string | null): DealStage {
  if (quoteStatus === "requested") return "requested";
  if (quoteStatus === "offered") return "offered";
  if (quoteStatus === "accepted") {
    if (!orderStatus || orderStatus === "pending_payment") return "awaiting_payment";
    if (ORDER_OPEN.includes(orderStatus)) return "paid";
    if (orderStatus === "completed") return "done";
    return "closed";
  }
  return "closed";
}
/** Open deals (shown in the Deals filter): anything not finished or closed. */
export const isOpenDeal = (s: DealStage) => s === "requested" || s === "offered" || s === "awaiting_payment" || s === "paid";
