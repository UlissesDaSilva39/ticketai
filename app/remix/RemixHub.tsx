"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BadgePoundSterling, Check, Crown, Disc3, Layers, Plus, Trophy } from "lucide-react";
import { gbp } from "@/lib/posts/shop";
import { splitLabel, stemsLabel } from "@/lib/remix/terms";
import { CoverLink, PlayCover, card } from "@/components/remix/bits";
import { ContestRow, FeaturedContest, WinnerRow, type ContestCard } from "@/components/remix/Contests";

type Person = { id: string; name: string } | null;
type Track = { id: string; title: string; artistName: string; owner: Person; genre: string | null; bpm: number | null; songKey: string | null; coverUrl: string | null; stemsPricePence: number; artistPct: number; status: string; stems: number; remixes: number; sales: number };
type Mine = Track & { earnedPence: number; waiting: number };
type Official = { id: string; title: string; trackId: string; trackTitle: string; artistName: string; remixer: string; genre: string | null; listingId: string | null; coverUrl: string | null; playUrl: string | null };

const meta = (t: Track) => [t.owner?.name ?? t.artistName, t.genre, t.bpm ? `${t.bpm} BPM` : null, t.songKey].filter(Boolean).join(" · ");

export default function RemixHub() {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [hub, setHub] = useState<{ ready: boolean; mine: Mine[]; official: Official[] } | null>(null);
  const [filter, setFilter] = useState("all");
  const [contests, setContests] = useState<{ live: ContestCard[]; winners: ContestCard[] } | null>(null);

  const load = useCallback(async () => {
    const [a, b, k] = await Promise.all([
      fetch("/api/remix/tracks", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { tracks: [] })).catch(() => ({ tracks: [] })),
      fetch("/api/remix/hub", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/remix/contests", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    setContests({ live: k?.live ?? [], winners: k?.winners ?? [] });
    setTracks(a.tracks ?? []);
    setHub(b ?? { ready: false, mine: [], official: [] });
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const genres = useMemo(() => [...new Set((tracks ?? []).map((t) => t.genre).filter(Boolean) as string[])].slice(0, 6), [tracks]);
  const shown = (tracks ?? []).filter((t) => filter === "all" || (filter === "free" ? t.stemsPricePence === 0 : t.genre === filter));
  const waiting = (hub?.mine ?? []).reduce((s, t) => s + t.waiting, 0);
  const chip = (id: string, label: string) => (
    <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={filter === id}
      className={`rounded-full px-3 py-1 text-sm font-semibold border ${filter === id ? "bg-emerald-700 border-emerald-700 text-white" : "border-gray-300 dark:border-zinc-700 text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zinc-800"}`}>{label}</button>
  );

  return (
    <>
      <main className="col-span-12 lg:col-span-6 space-y-4 min-w-0">
        <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="remix-hero">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">GRID Remix</p>
          <h1 className="text-2xl font-bold mt-1">Remix my tracks. Get paid on every remix.</h1>
          <p className="text-emerald-50/90 mt-2 text-sm">Producers open their tracks for remixes and sell the stems. Remixers make official remixes, and every sale is split automatically between the original artist and the remixer.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/remix/new" className="px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1" data-testid="open-track"><Plus className="w-4 h-4" aria-hidden="true" />Open a track for remixes</Link>
            <a href="#open" className="px-5 py-2.5 rounded-full font-bold border-2 border-white/70 hover:bg-white/10 inline-flex items-center gap-1"><Layers className="w-4 h-4" aria-hidden="true" />Browse stems</a>
          </div>
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px]">
            {([[Layers, "Get stems"], [Disc3, "Remix"], [Check, "Artist approves"], [BadgePoundSterling, "Both get paid"]] as const).map(([Icon, l], i) => <div key={l} className="rounded-lg bg-white/10 py-2"><Icon className="w-4 h-4 mx-auto" aria-hidden="true" /><b className="block mt-1">{i + 1}. {l}</b></div>)}
          </div>
        </section>

        {hub && !hub.ready && <p className={`${card} p-4 text-sm text-gray-600`} role="status">GRID Remix is being set up. Check back soon.</p>}

        <section className={`${card} p-4`} data-testid="hub-contests">
          <div className="flex items-center justify-between"><h2 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-1.5"><Trophy className="w-5 h-5 text-amber-500" aria-hidden="true" />Remix contests</h2><Link href="/remix/contests" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">All contests</Link></div>
          {!contests ? <div className="mt-3 h-24 rounded-xl bg-gray-50 dark:bg-zinc-800 animate-pulse" /> : contests.live.length === 0 && contests.winners.length === 0 ? (
            <p className="mt-2 text-sm text-gray-500">No contests running yet. <Link href="/remix/contest/new" className="font-bold text-emerald-700 dark:text-emerald-400">Run the first one</Link> and get more remixes of your track.</p>
          ) : (
            <div className="mt-3">
              {contests.live[0] && <FeaturedContest c={contests.live[0]} />}
              {contests.live.slice(1, 4).map((c) => <ContestRow key={c.id} c={c} />)}
              {contests.winners.slice(0, 2).map((c) => <WinnerRow key={c.id} c={c} />)}
            </div>
          )}
        </section>

        <section id="open" className={`${card} p-4 scroll-mt-20`} data-testid="open-tracks">
          <h2 className="font-bold text-lg text-gray-900 dark:text-white">Open for remixes</h2>
          <div className="mt-2 flex flex-wrap gap-2">{chip("all", "All")}{genres.map((g) => chip(g, g))}{chip("free", "Free stems")}</div>
          {tracks === null ? <div className="mt-3 h-20 rounded-xl bg-gray-50 dark:bg-zinc-800 animate-pulse" /> : shown.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 p-6 text-center">
              <Disc3 className="w-8 h-8 mx-auto text-emerald-600" aria-hidden="true" />
              <p className="mt-2 font-semibold text-gray-900 dark:text-white">No tracks open for remixes yet</p>
              <p className="text-sm text-gray-500">Be the first: open one of your tracks and sell the stems.</p>
              <Link href="/remix/new" className="mt-3 inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">Open a track</Link>
            </div>
          ) : shown.map((t) => (
            <div key={t.id} className="mt-3 rounded-xl border border-gray-100 dark:border-zinc-800 p-3 flex items-center gap-3" data-testid="remix-row">
              <CoverLink id={t.id} href={`/remix/track/${t.id}`} cover={t.coverUrl} label={t.title} />
              <span className="flex-1 min-w-0">
                <Link href={`/remix/track/${t.id}`} className="block font-bold text-gray-900 dark:text-white hover:underline truncate">{t.title}</Link>
                <span className="block text-xs text-gray-500 truncate">{meta(t)}</span>
                <span className="block text-xs text-gray-600 dark:text-gray-400"><b>Remix split</b> {splitLabel(t.artistPct)} · {t.remixes} remix{t.remixes === 1 ? "" : "es"}</span>
              </span>
              <span className="text-right shrink-0">
                <b className="block text-sm text-gray-900 dark:text-white">{stemsLabel(t.stemsPricePence)}</b>
                <Link href={`/remix/track/${t.id}#get`} className="mt-1 inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5">{t.stemsPricePence ? "Buy stems" : "Get stems"}</Link>
              </span>
            </div>
          ))}
        </section>

        <section className={`${card} p-4`} data-testid="official-remixes">
          <h2 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-1.5"><Disc3 className="w-5 h-5 text-emerald-600" aria-hidden="true" />Official remixes</h2>
          <p className="text-xs text-gray-500">Approved by the original artist. License them for videos, ads and film.</p>
          {!hub ? <div className="mt-3 h-24 rounded-xl bg-gray-50 dark:bg-zinc-800 animate-pulse" /> : hub.official.length === 0 ? <p className="mt-2 text-sm text-gray-500">No official remixes yet. The first ones will show here.</p> : (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {hub.official.map((o) => (
                <div key={o.id} className="rounded-xl border border-gray-100 dark:border-zinc-800 overflow-hidden">
                  <PlayCover id={o.id} url={o.playUrl} cover={o.coverUrl} label={o.title} size="w-full h-24" round="rounded-none" />
                  <div className="p-3">
                    <b className="block text-sm text-gray-900 dark:text-white">{o.title}</b>
                    <span className="block text-xs text-gray-500">{o.remixer} × {o.artistName}</span>
                    <div className="mt-2 flex gap-2">
                      {o.listingId && <Link href={`/licensing/deal/${o.listingId}`} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5">License</Link>}
                      <Link href={`/remix/track/${o.trackId}`} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-3 py-1.5">Original</Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <aside className="col-span-12 lg:col-span-3 space-y-4">
        <section className={`${card} p-4`} data-testid="my-remix-tracks">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">Your remix tracks</h2>
          {!hub ? <div className="mt-3 h-16 rounded-lg bg-gray-50 dark:bg-zinc-800 animate-pulse" /> : hub.mine.length === 0 ? (
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Open a track and earn from every stem pack and official remix. <Link href="/remix/new" className="font-bold text-emerald-700 dark:text-emerald-400">Open a track</Link></p>
          ) : (
            <>
              {hub.mine.map((t) => (
                <Link key={t.id} href={`/remix/track/${t.id}`} className="mt-3 flex items-start justify-between gap-2 group">
                  <span className="min-w-0"><b className="block text-gray-900 dark:text-white group-hover:underline truncate">{t.title}</b><span className="text-xs text-gray-500">{t.status === "draft" ? "Draft: finish setting up" : t.status === "closed" ? "Closed" : `${t.remixes} remix${t.remixes === 1 ? "" : "es"} · ${t.sales} stem sale${t.sales === 1 ? "" : "s"}`}</span></span>
                  <b className="text-emerald-700 dark:text-emerald-400 shrink-0">{gbp(t.earnedPence)}</b>
                </Link>
              ))}
              {waiting > 0 && <p className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-200 text-sm px-3 py-2" data-testid="waiting"><b>{waiting} remix{waiting === 1 ? "" : "es"} waiting</b> for your approval</p>}
            </>
          )}
        </section>
        <section className={`${card} p-4`}>
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">How you earn</h2>
          <p className="mt-2 text-sm"><b className="block text-gray-900 dark:text-white">Stem sales</b><span className="text-gray-500">You keep 90% of every stem pack (95% on Premium)</span></p>
          <p className="mt-2 text-sm"><b className="block text-gray-900 dark:text-white">Official remix sales</b><span className="text-gray-500">Licences split artist / remixer automatically</span></p>
          <p className="mt-2 text-sm"><b className="block text-gray-900 dark:text-white">More reach</b><span className="text-gray-500">Every remix brings your track to a new audience</span></p>
        </section>
        <section className={`${card} p-4`}>
          <span className="text-[10px] font-bold rounded bg-amber-100 text-amber-800 px-1.5 py-0.5">PRO</span>
          <h2 className="mt-2 font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Crown className="w-4 h-4 text-amber-500" aria-hidden="true" />Run remix contests</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Pro members run contests with cash prizes; Premium contests are featured at the top. More entries means more stem sales.</p>
          <Link href="/remix/contest/new" className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-2 inline-flex items-center justify-center gap-1" data-testid="run-contest"><Trophy className="w-4 h-4" aria-hidden="true" />Start a contest</Link>
        </section>
      </aside>
    </>
  );
}
