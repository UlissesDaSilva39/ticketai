// Pure rules for GRID Boost (safe in the browser and in tests).
import { PROMO_PLANS, type PromoKind, type PromoPlan } from "./catalog";

const DAY = 86_400_000;

/** "£2.33 a day" for a plan. */
export const perDay = (plan: { pence: number; days: number }) => `£${(Math.round(plan.pence / plan.days) / 100).toFixed(2)} a day`;
export const pounds = (p: number) => `£${(p / 100).toFixed(2)}`;

/** Lives last hours, not days: they can only be boosted for 24 hours. */
export const plansFor = (kind: PromoKind) => (kind === "live" ? PROMO_PLANS.filter((p) => p.id === "1d") : PROMO_PLANS);
export const planAllowed = (kind: PromoKind, plan: PromoPlan) => plansFor(kind).some((p) => p.id === plan);

/**
 * Refund for a boost whose item was removed early: the whole unused days, at the plan's day rate.
 * 3 days (£6.99) removed after 20 hours -> 2 unused days -> £4.66.
 */
export function unusedDaysRefund(b: { amount_pence: number; plan: string; starts_at: string | null; ends_at: string | null }, removedAt: Date): number {
  const plan = PROMO_PLANS.find((p) => p.id === b.plan);
  if (!plan || !b.ends_at || !b.starts_at) return 0;
  const left = new Date(b.ends_at).getTime() - removedAt.getTime();
  const days = Math.min(plan.days, Math.floor(left / DAY));
  if (days <= 0) return 0;
  return Math.min(b.amount_pence, Math.round((b.amount_pence * days) / plan.days));
}

/** "4.1× usual" (null when there's no fair baseline). */
export function timesUsual(during: number, usual: number): string | null {
  if (usual <= 0 || during <= usual) return null;
  const x = during / usual;
  return `${x >= 10 ? Math.round(x) : x.toFixed(1)}× usual`;
}

export type Candidate = {
  kind: PromoKind;
  id: string;
  title: string;
  createdAt?: string | null;
  live?: boolean;
  watching?: number | null;
  likes?: number;
  usualLikes?: number;
  views?: number;
  sales?: number;
  promoted?: boolean;
};
export type Suggestion = { kind: PromoKind; id: string; title: string; reason: string; score: number };

const ago = (iso: string, now: number) => {
  const h = Math.max(1, Math.round((now - Date.parse(iso)) / 3_600_000));
  return h < 24 ? `${h}h ago` : h < 48 ? "yesterday" : `${Math.round(h / 24)} days ago`;
};

/** "Best to boost now": what's likely to get the most from a boost, with an honest reason. */
export function suggest(cands: Candidate[], now = Date.now()): Suggestion[] {
  const out: Suggestion[] = [];
  for (const c of cands) {
    if (c.promoted) continue;
    if (c.kind === "live" && c.live) out.push({ kind: c.kind, id: c.id, title: c.title, score: 100, reason: `You're live now${c.watching ? ` · ${c.watching} watching` : ""} · a boost puts it first in Live now` });
    else if (c.kind === "post" && c.createdAt && now - Date.parse(c.createdAt) < 2 * DAY && (c.likes ?? 0) >= 3 && (c.usualLikes ?? 0) > 0 && (c.likes ?? 0) >= 2 * (c.usualLikes ?? 0))
      out.push({ kind: c.kind, id: c.id, title: c.title, score: 80, reason: `Posted ${ago(c.createdAt, now)} · ${Math.floor((c.likes ?? 0) / (c.usualLikes ?? 1))}× your usual likes already` });
    else if (c.kind === "post" && c.createdAt && now - Date.parse(c.createdAt) < DAY)
      out.push({ kind: c.kind, id: c.id, title: c.title, score: 50, reason: `Your newest post · ${ago(c.createdAt, now)}` });
    else if (c.kind === "listing" && c.createdAt && now - Date.parse(c.createdAt) < 7 * DAY && !(c.sales ?? 0))
      out.push({ kind: c.kind, id: c.id, title: c.title, score: 60, reason: `Listed ${ago(c.createdAt, now)} · no sale yet` });
    else if (c.kind === "service" && !(c.sales ?? 0)) out.push({ kind: c.kind, id: c.id, title: c.title, score: 40, reason: "No bookings yet · first in GRID Services while it runs" });
    else if (c.kind === "profile") out.push({ kind: c.kind, id: c.id, title: c.title, score: 30, reason: "First in People to follow, for promoters, artists and A&Rs" });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}
