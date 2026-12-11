"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, Sparkles, X } from "lucide-react";
import type { Brief } from "@/lib/bookings/core";

export type AiResult = { id: string; username: string; name: string; avatar: string | null; roles: string[]; genres: string[]; city: string | null; fromPence: number | null; reasons: string[] };
type Chip = { key: keyof Brief; value: string; label: string };
const COLORS = ["bg-pink-500", "bg-indigo-500", "bg-amber-500", "bg-emerald-500", "bg-sky-500", "bg-rose-500"];
const ROLE: Record<string, string> = { artist: "Artist", dj: "DJ", vocalist: "Vocalist", musician: "Musician", band: "Band" };

/** "Book talent with AI": plain words in, real GRID artists out, with the facts behind each match. */
export default function AiTalent({ signedIn, orgId, onOffer }: { signedIn: boolean; orgId: string | null; onOffer: (a: AiResult, brief: Brief) => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<{ brief: Brief; chips: Chip[]; results: AiResult[] } | null>(null);

  async function run(body: Record<string, unknown>) {
    setBusy(true); setErr("");
    const r = await fetch("/api/business/talent-search", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, orgId }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr(d.error || "Couldn't search right now. Try again.");
    setRes(d);
  }
  function drop(c: Chip) {
    if (!res) return;
    const b = { ...res.brief } as Brief;
    if (c.key === "roles") b.roles = b.roles.filter((r) => r !== c.value);
    else if (c.key === "genres") b.genres = b.genres.filter((g) => g !== c.value);
    else (b as Record<string, unknown>)[c.key] = null;
    run({ q, brief: b });
  }

  return (
    <section id="ai" className="bg-white dark:bg-zinc-900 rounded-xl border border-emerald-300 dark:border-emerald-800 shadow-sm p-5 scroll-mt-20" aria-labelledby="ai-h">
      <div className="flex items-center gap-2"><Sparkles className="w-5 h-5 text-emerald-600" aria-hidden="true" /><h2 id="ai-h" className="font-bold text-lg text-gray-900 dark:text-white">Book talent with AI</h2><span className="text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700 px-1.5 rounded">New</span></div>
      <p className="text-sm text-gray-500">Say what you need in your own words. We only suggest real GRID artists, and only ones who aren&apos;t already booked on GRID that night.</p>
      {signedIn ? (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); run({ q }); }}>
          <input aria-label="What do you need?" value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} placeholder="Afro house or techno DJ, Sat 14 March, 300 cap, London, up to £450" className="flex-1 min-w-0 text-sm border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2.5 bg-gray-50 dark:bg-zinc-800 focus:outline-none focus:border-emerald-500" />
          <button type="submit" disabled={busy || q.trim().length < 3} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold px-4 rounded-lg shrink-0">{busy ? "Finding…" : "Find talent"}</button>
        </form>
      ) : <Link href="/login?redirect=/business%23ai" className="mt-3 inline-block text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg">Log in to search</Link>}
      {err && <p role="alert" className="text-sm text-red-600 mt-2">{err}</p>}
      {res && (
        <>
          {res.chips.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
              {res.chips.map((c) => <button key={`${c.key}-${c.value}`} onClick={() => drop(c)} aria-label={`Remove ${c.label}`} className="bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 rounded-full pl-2.5 pr-1.5 py-1 font-semibold text-gray-700 dark:text-gray-300 inline-flex items-center gap-1">{c.label}<X className="w-3 h-3" aria-hidden="true" /></button>)}
              <span className="text-gray-500">What we understood. Tap to remove.</span>
            </div>
          )}
          {res.results.length === 0 ? (
            <p className="mt-4 text-sm text-gray-500">No artists on GRID match all of that yet. Remove a filter above, or <Link href="/jobs?post=1" className="font-semibold text-emerald-700 hover:underline">post the gig for free</Link> so artists can apply.</p>
          ) : (
            <ul className="mt-3 divide-y divide-gray-100 dark:divide-zinc-800">{res.results.map((a, i) => (
              <li key={a.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {a.avatar ? <img src={a.avatar} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" /> : <div className={`w-12 h-12 rounded-full ${COLORS[i % COLORS.length]} text-white grid place-items-center font-bold shrink-0`} aria-hidden="true">{a.name[0]?.toUpperCase()}</div>}
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-900 dark:text-white"><Link href={`/u/${a.username}`} className="hover:underline">{a.name}</Link></p>
                    <p className="text-xs text-gray-600 dark:text-gray-400">{[a.roles.map((r) => ROLE[r] ?? r).join(" · "), a.genres.slice(0, 2).join(", "), a.city].filter(Boolean).join(" · ")}</p>
                    <p className="text-xs mt-1 flex flex-wrap gap-1">{a.reasons.map((w) => <span key={w} className="bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 rounded px-1.5 py-0.5 inline-flex items-center gap-0.5"><Check className="w-3 h-3" aria-hidden="true" />{w}</span>)}</p>
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <Link href={`/epk/${a.username}`} className="text-xs border border-emerald-600 text-emerald-700 dark:text-emerald-400 font-semibold px-3 py-1.5 rounded-lg hover:bg-emerald-50">EPK</Link>
                  <button onClick={() => onOffer(a, res.brief)} className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-3 py-1.5 rounded-lg">Send offer</button>
                </div>
              </li>
            ))}</ul>
          )}
          <p className="text-xs text-gray-500 mt-2">Every reason comes from GRID data: genres, calendars, prices, reviews and follows. The AI only reads your request.</p>
        </>
      )}
    </section>
  );
}
