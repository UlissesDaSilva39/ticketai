"use client";

import { useState } from "react";

type Cat = "streaming" | "songwriting" | "performance" | "grid" | "other";
type Month = { month: string } & Record<Cat, number>;

// Money per month, stacked by type. Colours checked for colour-blind
// separation in light and dark mode; 2px gaps between segments; rounded top;
// legend always shown; hover/keyboard tooltip; table view.
const ORDER: Cat[] = ["streaming", "songwriting", "performance", "grid", "other"];
const LABEL: Record<Cat, string> = { streaming: "Streaming & downloads", songwriting: "Songwriting (PRS)", performance: "Performer (PPL)", grid: "GRID sales & licences", other: "Other" };
const FILL: Record<Cat, string> = {
  streaming: "fill-emerald-600 dark:fill-emerald-500 bg-emerald-600 dark:bg-emerald-500",
  songwriting: "fill-violet-600 dark:fill-violet-500 bg-violet-600 dark:bg-violet-500",
  performance: "fill-amber-600 dark:fill-amber-600 bg-amber-600 dark:bg-amber-600",
  grid: "fill-blue-600 dark:fill-blue-500 bg-blue-600 dark:bg-blue-500",
  other: "fill-pink-600 dark:fill-pink-500 bg-pink-600 dark:bg-pink-500",
};
const W = 720, H = 240, L = 52, R = 8, T = 12, B = 28;
const money = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const mLabel = (m: string, long = false) => new Date(`${m}T12:00:00Z`).toLocaleDateString("en-GB", long ? { month: "long", year: "numeric" } : { month: "short" });
function niceMax(v: number) {
  if (v <= 10) return 10;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].find((x) => x * p >= v)! * p;
}

export default function RoyaltiesChart({ months }: { months: Month[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const used = ORDER.filter((c) => months.some((m) => m[c] !== 0));
  const totals = months.map((m) => ORDER.reduce((s, c) => s + Math.max(0, m[c]), 0));
  const max = niceMax(Math.max(...totals));
  const slot = (W - L - R) / months.length;
  const bw = Math.min(36, slot * 0.6);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const h = hover !== null ? months[hover] : null;

  return (
    <figure>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-700 dark:text-gray-300" aria-label="Legend">
        {used.map((c) => (
          <li key={c} className="inline-flex items-center gap-1.5"><span className={`w-2.5 h-2.5 rounded-sm ${FILL[c]}`} aria-hidden="true" />{LABEL[c]}</li>
        ))}
      </ul>
      <div className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Royalties per month for the last 12 months, stacked by type. Total ${money(totals.reduce((a, b) => a + b, 0))}. Use the table below for exact numbers.`} onPointerLeave={() => setHover(null)}>
          {[0, max / 2, max].map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-gray-200 dark:stroke-zinc-800" strokeWidth={1} />
              <text x={L - 8} y={y(t) + 4} textAnchor="end" className="fill-gray-500 text-[11px]">£{Math.round(t).toLocaleString("en-GB")}</text>
            </g>
          ))}
          {months.map((m, i) => {
            const cx = L + slot * i + slot / 2;
            let acc = 0;
            const segs = ORDER.filter((c) => m[c] > 0).map((c) => {
              const y0 = y(acc), y1 = y(acc + m[c]);
              acc += m[c];
              return { c, top: y1, height: Math.max(0, y0 - y1) };
            });
            return (
              <g key={m.month}>
                {segs.map((s, k) => {
                  const isTop = k === segs.length - 1;
                  const gap = k > 0 ? 2 : 0; // 2px surface gap between stacked segments
                  const ht = Math.max(0, s.height - gap);
                  return isTop && ht > 4 ? (
                    <path key={s.c} className={FILL[s.c]} d={`M${cx - bw / 2},${s.top + ht} V${s.top + 4} Q${cx - bw / 2},${s.top} ${cx - bw / 2 + 4},${s.top} H${cx + bw / 2 - 4} Q${cx + bw / 2},${s.top} ${cx + bw / 2},${s.top + 4} V${s.top + ht} Z`} />
                  ) : (
                    <rect key={s.c} className={FILL[s.c]} x={cx - bw / 2} y={s.top} width={bw} height={ht} />
                  );
                })}
                <text x={cx} y={H - 8} textAnchor="middle" className="fill-gray-500 text-[11px]">{mLabel(m.month)}</text>
                <rect x={cx - slot / 2} y={T} width={slot} height={H - T - B} fill="transparent" tabIndex={0} aria-label={`${mLabel(m.month, true)}: ${money(totals[i])}`} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} className="outline-none focus-visible:stroke-emerald-500" />
              </g>
            );
          })}
          {hover !== null && <rect x={L + slot * hover} y={T} width={slot} height={H - T - B} className="fill-gray-900/5 dark:fill-white/5 pointer-events-none" />}
        </svg>
        {h && hover !== null && (
          <div role="status" className="pointer-events-none absolute top-0 z-10 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg px-3 py-2 text-xs min-w-60 whitespace-nowrap" style={{ left: `${((L + slot * hover + slot / 2) / W) * 100}%`, transform: hover > months.length / 2 ? "translateX(calc(-100% - 16px))" : "translateX(16px)" }}>
            <p className="font-bold text-gray-900 dark:text-white">{mLabel(h.month, true)} · {money(totals[hover])}</p>
            {ORDER.filter((c) => h[c] !== 0).map((c) => (
              <p key={c} className="flex justify-between gap-3 text-gray-700 dark:text-gray-300"><span><span className={`inline-block w-2 h-2 rounded-sm mr-1.5 ${FILL[c]}`} />{LABEL[c]}</span><span className="tabular-nums">{money(h[c])}</span></p>
            ))}
            {totals[hover] === 0 && <p className="text-gray-500">Nothing this month</p>}
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-gray-500 hover:text-emerald-700">Show as a table</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr className="text-gray-500"><th className="py-1 font-semibold">Month</th>{used.map((c) => <th key={c} className="py-1 font-semibold text-right">{LABEL[c]}</th>)}<th className="py-1 font-semibold text-right">Total</th></tr></thead>
            <tbody>{[...months].reverse().map((m, ri) => <tr key={m.month} className="border-t border-gray-100 dark:border-zinc-800 text-gray-800 dark:text-gray-200"><td className="py-1">{mLabel(m.month, true)}</td>{used.map((c) => <td key={c} className="py-1 text-right tabular-nums">{money(m[c])}</td>)}<td className="py-1 text-right tabular-nums font-semibold">{money(totals[months.length - 1 - ri])}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
