// Promote your music: shared (client-safe) rules for reviewers and pitch prices.
import { REVIEWER_SHARE } from "@/lib/submissions/catalog";

export const REVIEWER_KINDS = [
  { id: "curator", label: "Playlist curator", plural: "Playlist curators" },
  { id: "a_and_r", label: "Label / A&R", plural: "Labels & A&R" },
  { id: "radio", label: "Radio", plural: "Radio" },
  { id: "press", label: "Blog / press", plural: "Blogs & press" },
  { id: "promoter", label: "Promoter", plural: "Promoters" },
  { id: "other", label: "Industry", plural: "Industry" },
] as const;
export type ReviewerKind = (typeof REVIEWER_KINDS)[number]["id"];
export const isReviewerKind = (v: unknown): v is ReviewerKind => REVIEWER_KINDS.some((k) => k.id === v);
export const kindLabel = (k: string | null | undefined) => REVIEWER_KINDS.find((x) => x.id === k)?.label ?? "Reviewer";

export const PRICE_MIN = 199, PRICE_MAX = 5000;      // £1.99 to £50 per pitch
export const MAX_PER_PITCH = 20;
export const BUNDLE_MIN = 5, BUNDLE_OFF = 0.1;        // 10% off when pitching to 5 or more
export const PREMIUM_OFF = 0.2;                       // Premium members save 20%
export const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;

/**
 * What the artist pays per reviewer, and what each reviewer earns. Reviewers always
 * earn their share of their own list price; discounts come out of GRID's share.
 */
export function pricePitch(listPrices: number[], premium: boolean) {
  const bundle = listPrices.length >= BUNDLE_MIN;
  const factor = (bundle ? 1 - BUNDLE_OFF : 1) * (premium ? 1 - PREMIUM_OFF : 1);
  const items = listPrices.map((list) => {
    const earn = Math.floor(list * REVIEWER_SHARE);
    const pay = Math.max(earn + 1, Math.round(list * factor));
    return { list, pay, earn };
  });
  const listTotal = listPrices.reduce((s, p) => s + p, 0);
  const total = items.reduce((s, i) => s + i.pay, 0);
  const notes = [bundle ? `${Math.round(BUNDLE_OFF * 100)}% off for ${BUNDLE_MIN}+ reviewers` : null, premium ? `Premium ${Math.round(PREMIUM_OFF * 100)}% off` : null].filter(Boolean) as string[];
  return { items, listTotal, total, saved: listTotal - total, notes, bundle };
}
