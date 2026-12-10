// GRID Problem centre: plain rules (no database), shared by the server, the pages and the tests.

export type OrderKind = "gear" | "digital" | "service" | "licence" | "stems";
export const ORDER_KINDS: OrderKind[] = ["gear", "digital", "service", "licence", "stems"];
export const isOrderKind = (v: unknown): v is OrderKind => typeof v === "string" && (ORDER_KINDS as string[]).includes(v);
export const KIND_LABEL: Record<OrderKind, string> = { gear: "Gear", digital: "Download / merch", service: "Service", licence: "Licence", stems: "Remix stems" };

export type Reason = "not_received" | "not_as_described" | "damaged" | "not_working" | "other";
export const REASONS: { id: Reason; label: string; kinds: OrderKind[] }[] = [
  { id: "not_received", label: "It hasn't arrived", kinds: ["gear", "digital", "service", "licence", "stems"] },
  { id: "not_as_described", label: "Not as described", kinds: ["gear", "digital", "service", "licence", "stems"] },
  { id: "damaged", label: "Arrived damaged", kinds: ["gear", "digital"] },
  { id: "not_working", label: "Doesn't work / wrong file", kinds: ["gear", "digital", "licence", "stems"] },
  { id: "other", label: "Something else", kinds: ["gear", "digital", "service", "licence", "stems"] },
];
export const isReason = (v: unknown): v is Reason => typeof v === "string" && REASONS.some((r) => r.id === v);
export const reasonLabel = (r: string) => REASONS.find((x) => x.id === r)?.label ?? "Something else";

export type Status = "awaiting_seller" | "awaiting_buyer" | "under_review" | "resolved" | "closed";
export const OPEN: Status[] = ["awaiting_seller", "awaiting_buyer", "under_review"];
export const isOpen = (s: string) => (OPEN as string[]).includes(s);

/** The seller has 24 hours to reply; the buyer 3 days to answer an offer; GRID aims to decide within 2 working days. */
export const SELLER_REPLY_HOURS = 24;
export const BUYER_REPLY_DAYS = 3;
export const GRID_DECIDE_WORKING_DAYS = 2;
export const REMIND_HOURS_LEFT = 4;
export const MAX_PHOTOS = 6;
export const REPORT_WINDOW_DAYS = 90;
const H = 3600_000;

export const sellerDue = (from: number) => new Date(from + SELLER_REPLY_HOURS * H).toISOString();
export const buyerDue = (from: number) => new Date(from + BUYER_REPLY_DAYS * 24 * H).toISOString();

/** Adds working days (Mon–Fri) to a time. */
export function addWorkingDays(from: number, days: number): number {
  const d = new Date(from);
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) left--;
  }
  return d.getTime();
}

/** "GRID-10234" */
export const caseRef = (no: number | string) => `GRID-${no}`;
/** Accepts "GRID-10234", "grid-10234" or "10234". */
export function parseCaseRef(v: string): number | null {
  const m = /^(?:grid-)?(\d{4,12})$/i.exec(String(v ?? "").trim());
  return m ? Number(m[1]) : null;
}

/** "21h left", "45 min left", "2h overdue" */
export function timeLeft(dueIso: string | null, now = Date.now()): { text: string; overdue: boolean; ms: number } | null {
  if (!dueIso) return null;
  const ms = Date.parse(dueIso) - now;
  const abs = Math.abs(ms);
  const t = abs >= H ? `${Math.floor(abs / H)}h` : `${Math.max(1, Math.round(abs / 60000))} min`;
  return { text: ms >= 0 ? `${t} left` : `${t} overdue`, overdue: ms < 0, ms };
}

/** The 4-step tracker: Submitted → Waiting for seller (or buyer) → Under review by GRID → Resolved. */
export function trackerStep(c: { status: string; escalated_at?: string | null }): number {
  if (c.status === "resolved" || c.status === "closed") return 3;
  if (c.status === "under_review") return 2;
  return 1;
}

/** Who needs to act next, in words, for the person looking. */
export function nextUp(c: { status: string; seller_due_at: string; buyer_due_at?: string | null }, me: "buyer" | "seller" | "grid", sellerName: string, buyerName: string, now = Date.now()) {
  if (c.status === "awaiting_seller") {
    const t = timeLeft(c.seller_due_at, now);
    return me === "seller" ? { text: `Your reply needed · ${t?.text}`, urgent: true } : { text: `Waiting for ${sellerName} · ${t?.text}`, urgent: false };
  }
  if (c.status === "awaiting_buyer") {
    const t = timeLeft(c.buyer_due_at ?? null, now);
    return me === "buyer" ? { text: `Your answer needed · ${t?.text ?? ""}`.trim(), urgent: true } : { text: `Waiting for ${buyerName} to answer your offer`, urgent: false };
  }
  if (c.status === "under_review") return { text: "Under review by GRID", urgent: false };
  return { text: c.status === "closed" ? "Closed" : "Resolved", urgent: false };
}

export type Outcome = "refund_full" | "refund_partial" | "release" | "closed_by_buyer";
const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;
export function outcomeText(o: { outcome: string | null; outcome_pence?: number | null; amount_pence?: number }): string {
  if (o.outcome === "refund_full") return `Refunded in full (${gbp(o.outcome_pence ?? o.amount_pence ?? 0)})`;
  if (o.outcome === "refund_partial") return `Partly refunded (${gbp(o.outcome_pence ?? 0)})`;
  if (o.outcome === "release") return "Payment released to the seller";
  if (o.outcome === "closed_by_buyer") return "Closed by the buyer (problem solved)";
  return "Open";
}

/** Text checks. Returns an error message or null. */
export function checkReport(b: { reason: unknown; details: unknown; photos?: unknown }, kind: OrderKind): string | null {
  if (!isReason(b.reason) || !REASONS.find((r) => r.id === b.reason)!.kinds.includes(kind)) return "Choose what went wrong.";
  const d = typeof b.details === "string" ? b.details.trim() : "";
  if (d.length < 10) return "Tell us a bit more (at least 10 characters).";
  if (d.length > 3000) return "Keep it under 3,000 characters.";
  if (b.photos !== undefined && (!Array.isArray(b.photos) || b.photos.length > MAX_PHOTOS)) return `Add up to ${MAX_PHOTOS} photos.`;
  return null;
}

/** Evidence paths must be inside the uploader's own folder of the private bucket. */
export const ownPhoto = (path: unknown, userId: string) =>
  typeof path === "string" && path.startsWith(`${userId}/`) && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|pdf)$/i.test(path);

/** Partial refund amount checks (pence). */
export function checkPartial(pence: unknown, max: number): string | null {
  const n = Number(pence);
  if (!Number.isInteger(n) || n < 100) return "Enter at least £1.";
  if (n >= max) return "That's the full amount. Choose a full refund instead.";
  return null;
}

/** Reply templates for the GRID team: acknowledge, explain the policy, offer a next step. */
export const TEMPLATES: { id: string; label: string; text: string }[] = [
  { id: "on_it", label: "We're on it", text: "Thanks for telling us. We've frozen the payment and we're looking at your case now. We'll come back to you within 2 working days." },
  { id: "policy", label: "Explain the policy", text: "Under GRID's buyer protection, the payment stays frozen until the problem is sorted. If the item isn't as described, you can get a full or partial refund; if it is, the payment goes to the seller." },
  { id: "more_proof", label: "Need more proof", text: "To decide fairly we need a bit more. Please add photos or screenshots showing the problem (and, for sellers, proof of sending or the file you delivered)." },
  { id: "refunded", label: "Refund issued", text: "We've reviewed the case and refunded you. It can take 5–10 days to show on your card. Sorry this one didn't work out." },
  { id: "released", label: "Payment released", text: "We've reviewed the case and released the payment to the seller, because the evidence shows the order was delivered as described. You can reply here if anything is missing." },
];
