"use client";

import { useState } from "react";

type Day = { day: string; views: number; clicks: number };

// Visits vs link clicks per day. One shared count axis, 2px lines, direct
// labels at the line ends, legend above, hover/keyboard crosshair + tooltip,
// and a table view. Colours were checked for colour-blind separation in both modes.
const W = 720, H = 240, L = 40, R = 64, T = 12, B = 28;
const fmtDay = (d: string, long = false) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = [1, 2, 2.5, 5, 10].find((x) => x * p >= v)!;
  return m * p;
}

export default function InsightsChart({ series }: { series: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = series.length;
  const max = niceMax(Math.max(1, ...series.map((d) => Math.max(d.views, d.clicks))));
  const x = (i: number) => L + (n <= 1 ? 0 : (i / (n - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const path = (k: "views" | "clicks") => series.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join("");
  const last = series[n - 1];
  const ticks = [0, max / 2, max];
  const xTicks = [0, Math.floor((n - 1) / 2), n - 1];
  const h = hover !== null ? series[hover] : null;
  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * (W - L - R);
    setHover(Math.max(0, Math.min(n - 1, Math.round((px / (W - L - R)) * (n - 1)))));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") setHover((v) => Math.min(n - 1, (v ?? -1) + 1));
    else if (e.key === "ArrowLeft") setHover((v) => Math.max(0, (v ?? n) - 1));
    else if (e.key === "Escape") setHover(null);
  };
  const totalV = series.reduce((s, d) => s + d.views, 0);
  const totalC = series.reduce((s, d) => s + d.clicks, 0);

  return (
    <figure>
      <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 dark:text-gray-400" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5"><span className="w-4 h-0.5 rounded bg-emerald-600 dark:bg-emerald-500" /> Visits</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-4 h-0.5 rounded bg-violet-600 dark:bg-violet-500" /> Link clicks</span>
      </div>
      <div className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Daily visits and link clicks over ${n} days: ${totalV} visits and ${totalC} clicks in total. Use the table below for exact numbers.`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-gray-200 dark:stroke-zinc-800" strokeWidth={1} />
              <text x={L - 8} y={y(t) + 4} textAnchor="end" className="fill-gray-500 text-[11px]">{Math.round(t)}</text>
            </g>
          ))}
          {xTicks.map((i, k) => (
            <text key={k} x={x(i)} y={H - 8} textAnchor={k === 0 ? "start" : k === 2 ? "end" : "middle"} className="fill-gray-500 text-[11px]">{series[i] ? fmtDay(series[i].day) : ""}</text>
          ))}
          <path d={path("clicks")} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-violet-600 dark:stroke-violet-500" />
          <path d={path("views")} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-emerald-600 dark:stroke-emerald-500" />
          {last && (
            <>
              <text x={W - R + 6} y={y(last.views) + 4} className="fill-gray-700 dark:fill-gray-300 text-[11px] font-semibold">Visits</text>
              <text x={W - R + 6} y={Math.max(y(last.clicks) + 4, y(last.views) + 18)} className="fill-gray-700 dark:fill-gray-300 text-[11px] font-semibold">Clicks</text>
            </>
          )}
          {h && hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="stroke-gray-400 dark:stroke-zinc-600" strokeWidth={1} />
              <circle cx={x(hover)} cy={y(h.views)} r={4.5} className="fill-emerald-600 dark:fill-emerald-500 stroke-white dark:stroke-zinc-900" strokeWidth={2} />
              <circle cx={x(hover)} cy={y(h.clicks)} r={4.5} className="fill-violet-600 dark:fill-violet-500 stroke-white dark:stroke-zinc-900" strokeWidth={2} />
            </g>
          )}
          <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="transparent" tabIndex={0} aria-label="Chart: use left and right arrow keys to read each day" onPointerMove={onMove} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onBlur={() => setHover(null)} className="outline-none focus-visible:stroke-emerald-500" />
        </svg>
        {h && hover !== null && (
          <div role="status" className="pointer-events-none absolute top-0 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg px-3 py-2 text-xs" style={{ left: `${(x(hover) / W) * 100}%`, transform: hover > n / 2 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}>
            <p className="font-bold text-gray-900 dark:text-white">{fmtDay(h.day, true)}</p>
            <p className="text-gray-700 dark:text-gray-300"><span className="inline-block w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-500 mr-1.5" />{h.views} visits</p>
            <p className="text-gray-700 dark:text-gray-300"><span className="inline-block w-2 h-2 rounded-full bg-violet-600 dark:bg-violet-500 mr-1.5" />{h.clicks} clicks</p>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-gray-500 hover:text-emerald-700">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead><tr className="text-gray-500"><th className="py-1 font-semibold">Day</th><th className="py-1 font-semibold text-right">Visits</th><th className="py-1 font-semibold text-right">Clicks</th></tr></thead>
            <tbody>{[...series].reverse().map((d) => <tr key={d.day} className="border-t border-gray-100 dark:border-zinc-800 text-gray-800 dark:text-gray-200"><td className="py-1">{fmtDay(d.day, true)}</td><td className="py-1 text-right tabular-nums">{d.views}</td><td className="py-1 text-right tabular-nums">{d.clicks}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
