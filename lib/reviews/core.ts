// GRID Reviews: plain rules (no database), shared by the server, the pages and the tests.

export type ReviewKind = "gear" | "digital" | "service" | "licence" | "stems" | "compose_use" | "compose_award";
export const REVIEW_KINDS: ReviewKind[] = ["gear", "digital", "service", "licence", "stems", "compose_use", "compose_award"];
export const isReviewKind = (v: unknown): v is ReviewKind => typeof v === "string" && (REVIEW_KINDS as string[]).includes(v);
export const KIND_LABEL: Record<ReviewKind, string> = { gear: "Gear", digital: "Download / merch", service: "Service", licence: "Licence", stems: "Remix stems", compose_use: "Compose Room part", compose_award: "Compose Room take" };

export type Direction = "buyer_to_seller" | "seller_to_buyer";

/** Quick tags people can tick. */
export const BUYER_TAGS = ["As described", "Well packed", "Fast delivery", "Great communication", "Good value", "Great quality"] as const;
export const SELLER_TAGS = ["Paid quickly", "Clear communication", "Easy to deal with", "Clear brief"] as const;
export const tagsFor = (d: Direction): readonly string[] => (d === "buyer_to_seller" ? BUYER_TAGS : SELLER_TAGS);

/** Reviews can be written up to 60 days after the order completes, and edited for 48 hours. */
export const REVIEW_WINDOW_DAYS = 60;
export const EDIT_HOURS = 48;
export const REMIND_AFTER_DAYS = 7;
export const TOP_RATED = { avg: 4.8, count: 10 };
const DAY = 86400000;

export const canEdit = (createdAt: string, now = Date.now()) => now - Date.parse(createdAt) < EDIT_HOURS * 3600_000;
export const inWindow = (completedAt: string | null, now = Date.now()) => !!completedAt && Date.parse(completedAt) <= now && now - Date.parse(completedAt) <= REVIEW_WINDOW_DAYS * DAY;

/** Checks a review. Returns an error message, or null. */
export function checkReview(b: { rating: unknown; tags?: unknown; body?: unknown }, d: Direction): string | null {
  const r = Number(b.rating);
  if (!Number.isInteger(r) || r < 1 || r > 5) return "Pick 1 to 5 stars.";
  if (b.tags !== undefined && (!Array.isArray(b.tags) || b.tags.some((t) => !tagsFor(d).includes(String(t))))) return "Pick tags from the list.";
  if (b.body !== undefined && b.body !== null && (typeof b.body !== "string" || b.body.trim().length > 2000)) return "Keep it under 2,000 characters.";
  if (r <= 2 && (typeof b.body !== "string" || b.body.trim().length < 10)) return "Tell people what went wrong (at least 10 characters), so the review is useful.";
  return null;
}
export const cleanTags = (v: unknown, d: Direction) => (Array.isArray(v) ? [...new Set(v.map(String).filter((t) => tagsFor(d).includes(t)))] : []);

export type Summary = { avg: number; count: number; dist: [number, number, number, number, number]; tags: { tag: string; n: number }[]; topRated: boolean };

/** Average (1 decimal), count, 1–5 breakdown (index 0 = 5 stars), most-mentioned tags, Top rated. */
export function summarise(rows: { rating: number; tags?: string[] | null }[]): Summary {
  const dist: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  const tagN = new Map<string, number>();
  let sum = 0;
  for (const r of rows) {
    const s = Math.min(5, Math.max(1, Math.round(r.rating)));
    dist[5 - s]++;
    sum += s;
    for (const t of r.tags ?? []) tagN.set(t, (tagN.get(t) ?? 0) + 1);
  }
  const count = rows.length;
  const avg = count ? Math.round((sum / count) * 10) / 10 : 0;
  const tags = [...tagN.entries()].map(([tag, n]) => ({ tag, n })).sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag)).slice(0, 4);
  return { avg, count, dist, tags, topRated: count >= TOP_RATED.count && avg >= TOP_RATED.avg };
}

/** "4.8 ★ (31)" */
export const ratingLabel = (s: { avg: number; count: number }) => (s.count ? `${s.avg.toFixed(1)} ★ (${s.count})` : "");

/** First name only, never an email. */
export const firstName = (full: string | null | undefined, username?: string | null) => {
  const n = full && !full.includes("@") ? full.trim().split(/\s+/)[0] : null;
  return n || username || "GRID member";
};

/** "3 days ago" */
export function ago(iso: string, now = Date.now()) {
  const d = Math.floor((now - Date.parse(iso)) / DAY);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 30) return `${d} days ago`;
  const m = Math.floor(d / 30);
  return m < 12 ? `${m} month${m === 1 ? "" : "s"} ago` : `${Math.floor(m / 12)} year${m >= 24 ? "s" : ""} ago`;
}
