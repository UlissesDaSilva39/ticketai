// Insights maths: turns raw GRID Link visits and clicks into the numbers and
// series the dashboard shows. Pure functions, unit-tested.
import { ctr, dailySeries } from "@/lib/link/core";

export type RawEvent = { type: string; created_at: string; label: string | null; referrer: string | null; visitor_hash: string | null };
export type PeriodTotals = { views: number; visitors: number; clicks: number; ctr: number };

export const PERIODS = [7, 28, 90, 365] as const;

/** The period asked for, capped by what the member's plan allows. */
export function pickPeriod(asked: unknown, maxDays: number) {
  const n = Number(asked);
  const want = (PERIODS as readonly number[]).includes(n) ? n : 28;
  return Math.min(want, maxDays);
}

const totals = (rows: RawEvent[]): PeriodTotals => {
  const views = rows.filter((r) => r.type === "view");
  const clicks = rows.filter((r) => r.type === "click").length;
  return { views: views.length, visitors: new Set(views.map((v) => v.visitor_hash)).size, clicks, ctr: ctr(views.length, clicks) };
};

/** % change from `before` to `now`; null when there's nothing to compare with. */
export const pctChange = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

function ranked(rows: RawEvent[], key: "label" | "referrer", empty: string, limit = 8) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = r[key] || empty;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([name, count]) => ({ name, count }));
}

/** Everything the dashboard needs for the last `days` days, compared with the `days` before. */
export function summarise(rows: RawEvent[], days: number, now = new Date()) {
  const start = now.getTime() - days * 86400000;
  const prevStart = start - days * 86400000;
  const cur = rows.filter((r) => +new Date(r.created_at) >= start);
  const prev = rows.filter((r) => +new Date(r.created_at) >= prevStart && +new Date(r.created_at) < start);
  const c = totals(cur);
  const p = totals(prev);
  return {
    days,
    current: c,
    previous: p,
    change: { views: pctChange(c.views, p.views), visitors: pctChange(c.visitors, p.visitors), clicks: pctChange(c.clicks, p.clicks) },
    series: dailySeries(cur, days, now),
    topLinks: ranked(cur.filter((r) => r.type === "click"), "label", "Link"),
    sources: ranked(cur.filter((r) => r.type === "view"), "referrer", "Direct or apps"),
  };
}
export type Summary = ReturnType<typeof summarise>;

/** CSV for download: one row per day, then the top links and sources. */
export function summaryCsv(s: Summary) {
  const cell = (v: string | number) => {
    const t = String(v);
    return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
  };
  const lines = ["date,visits,link_clicks", ...s.series.map((d) => `${d.day},${d.views},${d.clicks}`), "", "top_link,clicks", ...s.topLinks.map((x) => `${cell(x.name)},${x.count}`), "", "source,visits", ...s.sources.map((x) => `${cell(x.name)},${x.count}`)];
  return lines.join("\n");
}
