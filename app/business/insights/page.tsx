"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Lock, Star, TrendingUp } from "lucide-react";
import { TALENT_CITIES } from "@/lib/bookings/core";

type Row = { id: string; username: string; name: string; avatar: string | null; genre: string | null; value: number; label: string; rating: number | null; reviews: number };
type Data = { city: string; kind: string; full: boolean; total: number; rows: Row[]; hidden: number; genres: string[] };
const KINDS = [
  { id: "rising", label: "Rising artists", hint: "Most new followers in the last 30 days", col: "New followers" },
  { id: "booked", label: "Most booked", hint: "Most paid GRID bookings in 90 days", col: "Bookings" },
  { id: "reviewed", label: "Best reviewed", hint: "4.5★ and up, 3+ reviews", col: "Rating" },
];
const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";

function Insights() {
  const sp = useSearchParams();
  const router = useRouter();
  const kind = KINDS.some((k) => k.id === sp.get("kind")) ? sp.get("kind")! : "rising";
  const city = sp.get("city") ?? "";
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/business/insights?kind=${kind}${city ? `&city=${encodeURIComponent(city)}` : ""}`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null).then((x) => alive && setD(x));
    return () => { alive = false; };
  }, [kind, city]);
  const go = (k: string, c: string) => router.replace(`/business/insights?kind=${k}&city=${encodeURIComponent(c)}`);
  const k = KINDS.find((x) => x.id === kind)!;
  const shown = d?.city ?? city;
  const cities = [...new Set([shown, ...TALENT_CITIES].filter(Boolean))];
  return (
    <div className="space-y-4">
      <div className={`${card} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-bold text-2xl text-gray-900 dark:text-white flex items-center gap-2"><TrendingUp className="w-6 h-6 text-emerald-600" aria-hidden="true" />Talent insights</h1>
          <select aria-label="City" value={shown} onChange={(e) => go(kind, e.target.value)} className="bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-sm rounded-lg px-3 py-2">{cities.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <p className="text-sm text-gray-500 mt-1">Who to book next, from real GRID follows, bookings and reviews.</p>
        <div className="grid sm:grid-cols-3 gap-3 mt-4">
          {KINDS.map((x) => (
            <button key={x.id} onClick={() => go(x.id, shown)} aria-pressed={x.id === kind} className={`text-left rounded-lg border p-3 ${x.id === kind ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700 hover:border-emerald-500"}`}>
              <span className="block text-sm font-bold text-gray-900 dark:text-white">{x.label}</span><span className="block text-xs text-gray-500">{x.hint}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={`${card} overflow-hidden`}>
        {!d ? <p className="p-5 text-sm text-gray-500">Loading…</p> : d.rows.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">Nothing to show for {d.city} yet. Try another city, or <Link href="/business#ai" className="font-semibold text-emerald-700 hover:underline">search with AI</Link>.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead><tr className="text-xs text-gray-500 text-left border-b border-gray-100 dark:border-zinc-800"><th className="p-3 font-semibold">#</th><th className="font-semibold">Artist</th><th className="font-semibold">Genre</th><th className="font-semibold">{k.col}</th><th className="font-semibold">Rating</th><th /></tr></thead>
              <tbody>{d.rows.map((r, i) => (
                <tr key={r.id} className="border-t border-gray-100 dark:border-zinc-800">
                  <td className="p-3 text-gray-500 tabular-nums">{i + 1}</td>
                  <td className="font-semibold"><Link href={`/u/${r.username}`} className="hover:underline">{r.name}</Link></td>
                  <td className="text-gray-700 dark:text-gray-300">{r.genre ?? "—"}</td>
                  <td className="tabular-nums">{kind === "rising" ? <>{r.value} <span className="font-bold text-emerald-700 dark:text-emerald-400">{r.label}</span></> : r.label}</td>
                  <td>{r.rating !== null ? <span className="inline-flex items-center gap-0.5"><Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />{r.rating.toFixed(1)}</span> : "—"}</td>
                  <td className="pr-3 text-right"><Link href={`/epk/${r.username}`} className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap">View EPK</Link></td>
                </tr>
              ))}
                {d.hidden > 0 && <tr className="border-t border-gray-100 dark:border-zinc-800"><td colSpan={6} className="p-3 text-center text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-zinc-800/50"><Lock className="inline w-3.5 h-3.5" aria-hidden="true" /> {d.hidden} more artist{d.hidden === 1 ? "" : "s"} in {d.city}, and a spreadsheet download, with <Link href="/pro" className="font-bold text-amber-600 hover:underline">Premium</Link></td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
        {d?.full ? <a href={`/api/business/insights?kind=${kind}&city=${encodeURIComponent(shown)}&format=csv`} className="inline-flex items-center gap-1 font-bold border border-emerald-600 text-emerald-700 px-3 py-1.5 rounded-full"><Download className="w-3.5 h-3.5" aria-hidden="true" />Download spreadsheet</a>
          : <Link href="/pro" className="inline-flex items-center gap-1 font-semibold text-gray-600"><Download className="w-3.5 h-3.5" aria-hidden="true" />Download (Premium)</Link>}
        <span>Top 10 is free for everyone. Counts only real GRID activity.</span>
        {d && d.genres.length > 0 && <span>Genres businesses searched in {d.city}: <b>{d.genres.join(", ")}</b></span>}
      </div>
    </div>
  );
}

export default function TalentInsightsPage() {
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <Link href="/business" className="text-sm text-gray-500 hover:underline">&larr; GRID Business</Link>
        <div className="mt-3"><Suspense fallback={<p className="text-sm text-gray-500">Loading…</p>}><Insights /></Suspense></div>
      </div>
    </div>
  );
}
