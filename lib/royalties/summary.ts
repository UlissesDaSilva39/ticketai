// Royalties dashboard maths: monthly totals by type, top tracks and sources.
// Pure, unit-tested.
import { isSource, songKey, SOURCES, type Category } from "./parse";

export type MoneyLine = { period: string; category: Category; title: string; source: string; store: string | null; amount_gbp: number };
export const CATEGORY_ORDER: Category[] = ["streaming", "songwriting", "performance", "grid", "other"];

/** The 12 months ending with `now`'s month, as "YYYY-MM-01". */
export function last12Months(now = new Date()) {
  const out: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

export function summariseRoyalties(lines: MoneyLine[], now = new Date()) {
  const months = last12Months(now);
  const byMonth = months.map((m) => ({ month: m, ...Object.fromEntries(CATEGORY_ORDER.map((c) => [c, 0])) })) as ({ month: string } & Record<Category, number>)[];
  const idx = new Map(months.map((m, i) => [m, i]));
  const year = String(now.getUTCFullYear());
  let ytd = 0, last12 = 0, all = 0;
  const tracks = new Map<string, number>(), sources = new Map<string, number>(), cats = new Map<Category, number>();
  // The same song can be written differently on each statement ("LAGOS NIGHTS" at PRS):
  // group by a simplified key and show the nicest spelling (not all capitals).
  const trackName = new Map<string, string>();
  for (const l of lines) {
    const a = Number(l.amount_gbp) || 0;
    all += a;
    if (l.period.startsWith(year)) ytd += a;
    const i = idx.get(l.period.slice(0, 7) + "-01");
    if (i !== undefined) {
      byMonth[i][l.category] += a;
      last12 += a;
    }
    const key = songKey(l.title) || l.title;
    const shown = trackName.get(key);
    if (!shown || (shown === shown.toUpperCase() && l.title !== l.title.toUpperCase())) trackName.set(key, l.title);
    tracks.set(key, (tracks.get(key) ?? 0) + a);
    const src = l.store || (isSource(l.source) ? SOURCES[l.source].name : l.source === "grid" ? "GRID" : l.source);
    sources.set(src, (sources.get(src) ?? 0) + a);
    cats.set(l.category, (cats.get(l.category) ?? 0) + a);
  }
  const monthTotals = byMonth.map((m) => CATEGORY_ORDER.reduce((s, c) => s + m[c], 0));
  const bestI = monthTotals.reduce((b, v, i) => (v > monthTotals[b] ? i : b), 0);
  const top = (m: Map<string, number>, n = 8) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, amount]) => ({ name, amount }));
  return {
    months: byMonth,
    monthTotals,
    ytd, last12, all,
    best: monthTotals[bestI] > 0 ? { month: months[bestI], amount: monthTotals[bestI] } : null,
    topTracks: top(tracks).map((t) => ({ ...t, name: trackName.get(t.name) ?? t.name })),
    topSources: top(sources),
    byCategory: CATEGORY_ORDER.map((c) => ({ category: c, amount: cats.get(c) ?? 0 })).filter((x) => x.amount !== 0),
  };
}
export type RoyaltySummary = ReturnType<typeof summariseRoyalties>;

export const gbp = (n: number, dp = 2) => `${n < 0 ? "-" : ""}£${Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
