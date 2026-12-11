"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { TrendingUp } from "lucide-react";

type Row = { id: string; username: string; name: string; genre: string | null; value: number; label: string };

/** Right-column card: who's rising in your city, and what businesses there search for. */
export default function InsightsCard({ city }: { city: string | null }) {
  const [d, setD] = useState<{ city: string; rows: Row[]; genres: string[] } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/business/insights?kind=rising${city ? `&city=${encodeURIComponent(city)}` : ""}`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((x) => alive && setD(x ?? { city: city ?? "London", rows: [], genres: [] }));
    return () => { alive = false; };
  }, [city]);
  return (
    <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" aria-labelledby="ti-h">
      <div className="flex items-center gap-2"><TrendingUp className="w-4 h-4 text-emerald-600" aria-hidden="true" /><h2 id="ti-h" className="font-bold text-sm text-gray-900 dark:text-white">Talent insights{d ? ` · ${d.city}` : ""}</h2></div>
      <p className="text-xs text-gray-500">Most new followers, last 30 days</p>
      {!d ? <p className="text-xs text-gray-500 mt-2">Loading…</p> : d.rows.length === 0 ? <p className="text-xs text-gray-500 mt-2">No new followers for artists here yet this month.</p> : (
        <ul className="mt-1">{d.rows.slice(0, 4).map((r) => (
          <li key={r.id} className="flex items-center justify-between py-2 border-b border-gray-100 dark:border-zinc-800 last:border-0">
            <Link href={`/u/${r.username}`} className="text-sm font-semibold text-gray-900 dark:text-white hover:underline min-w-0 truncate">{r.name}<span className="block text-xs text-gray-500 font-normal">{r.genre ?? `${r.value} new followers`}</span></Link>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">{r.label}</span>
          </li>
        ))}</ul>
      )}
      {d && d.genres.length > 0 && <p className="text-xs text-gray-500 mt-2">Genres businesses searched here: {d.genres.map((g, i) => <span key={g}><b>{g}</b>{i < d.genres.length - 1 ? ", " : ""}</span>)}</p>}
      <Link href={`/business/insights${d ? `?city=${encodeURIComponent(d.city)}` : ""}`} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-2 inline-block hover:underline">See the full report →</Link>
    </section>
  );
}
