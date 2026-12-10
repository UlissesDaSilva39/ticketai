// GRID Compose Room parts library and "Parts wanted": pure rules (unit-tested).
import { isPartType, type PartType } from "./core";

/** GRID's share of a part sale or a Parts wanted fee. Premium composers pay half. */
export const PARTS_FEE_RATE = { free: 0.2, pro: 0.2, premium: 0.1 } as const;
export const feeRateFor = (tier: string | null | undefined) => (tier === "premium" ? PARTS_FEE_RATE.premium : PARTS_FEE_RATE.free);
export const feeFor = (pence: number, rate: number) => Math.round(pence * rate);
/** What the composer keeps from a sale. */
export const composerEarn = (pence: number, rate: number) => pence - feeFor(pence, rate);

export const SPLIT_OPTIONS = [2.5, 5, 7.5, 10, 15, 20] as const;
export const DEFAULT_PRICE_PENCE = 499;
export const DEFAULT_EXCLUSIVE_PENCE = 4900;
export const DEFAULT_SPLIT = 5;

export const LIMITS = {
  price: { min: 99, max: 50000 },
  exclusive: { min: 999, max: 500000 },
  fee: { min: 1000, max: 500000 },
} as const;

/** "4.99" or "£4.99" or 4.99 → 499 pence; null when it isn't a price. */
export function toPence(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) : null;
  if (typeof v !== "string") return null;
  const s = v.trim().replace(/^£/, "").replace(/,/g, "");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export const isSplit = (v: unknown): v is number => typeof v === "number" && (SPLIT_OPTIONS as readonly number[]).includes(v);

export type OfferInput = { pricePence: number; exclusivePence: number | null; splitPct: number };
/** Checks a library offer. Returns the cleaned offer, or an error message. */
export function checkOffer(b: { price?: unknown; exclusive?: unknown; split?: unknown }): OfferInput | string {
  const pricePence = toPence(b.price);
  if (pricePence === null || pricePence < LIMITS.price.min || pricePence > LIMITS.price.max) return "Set a price per use from £0.99 to £500.";
  let exclusivePence: number | null = null;
  if (b.exclusive !== undefined && b.exclusive !== null && b.exclusive !== "") {
    exclusivePence = toPence(b.exclusive);
    if (exclusivePence === null || exclusivePence < LIMITS.exclusive.min || exclusivePence > LIMITS.exclusive.max) return "Set an exclusive price from £9.99 to £5,000, or leave it empty.";
    if (exclusivePence <= pricePence) return "The exclusive price must be more than the price per use.";
  }
  const splitPct = Number(b.split);
  if (!isSplit(splitPct)) return "Choose your split share.";
  return { pricePence, exclusivePence, splitPct };
}

export type RequestInput = { part: PartType; title: string; details: string | null; feePence: number; splitPct: number };
export function checkRequest(b: { part?: unknown; title?: unknown; details?: unknown; fee?: unknown; split?: unknown }): RequestInput | string {
  if (!isPartType(b.part) || b.part === "full_mix") return "Choose the part you need.";
  const title = String(b.title ?? "").trim().replace(/\s+/g, " ");
  if (title.length < 3 || title.length > 140) return "Describe the part in 3 to 140 characters.";
  const details = String(b.details ?? "").trim().slice(0, 1500) || null;
  const feePence = toPence(b.fee);
  if (feePence === null || feePence < LIMITS.fee.min || feePence > LIMITS.fee.max) return "Set a fee from £10 to £5,000.";
  const splitPct = Number(b.split);
  if (!isSplit(splitPct)) return "Choose the split share you'll give.";
  return { part: b.part, title, details, feePence, splitPct };
}

/** Promised minimum shares that a proposed split sheet doesn't honour ([] when fine). */
export function brokenPromises(shares: { userId: string; pct: number }[], promises: { userId: string; pct: number }[]): { userId: string; pct: number }[] {
  const need = new Map<string, number>();
  for (const p of promises) need.set(p.userId, Math.round(((need.get(p.userId) ?? 0) + p.pct) * 10) / 10);
  return [...need].filter(([id, pct]) => (shares.find((s) => s.userId === id)?.pct ?? 0) < pct).map(([userId, pct]) => ({ userId, pct }));
}

/** Library filters from the address bar, cleaned. */
export function libraryFilters(q: Record<string, string | undefined>) {
  const part = isPartType(q.part) && q.part !== "full_mix" ? q.part : "";
  const text = String(q.q ?? "").replace(/[^\p{L}\p{N} &'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const genre = String(q.genre ?? "").replace(/[^\p{L}\p{N} &-]/gu, "").trim().slice(0, 40);
  const bpmMin = Math.max(0, Math.min(300, Number.parseInt(q.bpmMin ?? "", 10) || 0));
  const bpmMax = Math.max(0, Math.min(300, Number.parseInt(q.bpmMax ?? "", 10) || 0));
  const sort = q.sort === "new" || q.sort === "price" ? q.sort : "popular";
  return { part, q: text, genre, bpmMin, bpmMax: bpmMax && bpmMax < bpmMin ? 0 : bpmMax, sort } as const;
}

export const gbp = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;
export const pctLabel = (n: number) => `${Number(n).toFixed(n % 1 ? 1 : 0)}%`;
