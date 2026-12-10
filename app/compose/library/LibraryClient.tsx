"use client";

// GRID Compose Room: the parts library. Browse parts other composers offer, listen, and pay once to
// use one in your track: the composer joins your split sheet at the share shown on the card.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BadgePoundSterling, Check, Crown, FileSignature, HandCoins, Layers, Lock, Pause, Play, Plus, Search, ShieldCheck, Users, X } from "lucide-react";
import { PART_TYPES, partLabel, partShort } from "@/lib/compose/core";
import { gbp, pctLabel } from "@/lib/compose/library-core";

type Person = { id: string; name: string; username: string | null; avatar: string | null } | null;
type Card = { id: string; title: string; part: string; genre: string | null; bpm: number | null; key: string | null; pricePence: number; exclusivePence: number | null; splitPct: number; uses: number; owner: Person; mine: boolean; pro: boolean };
type Track = { id: string; title: string; genre: string | null; bpm: number | null };
type Data = { ready: boolean; cards: Card[]; tracks: Track[]; earnings: { uses: number; usesPence: number; takes: number; takesPence: number; offers: number } | null };

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const label = "text-xs font-bold uppercase tracking-wider text-gray-500";
const GR = ["from-sky-400 to-indigo-700", "from-amber-400 to-rose-600", "from-emerald-400 to-emerald-800", "from-fuchsia-400 to-purple-800", "from-orange-300 to-red-700", "from-teal-300 to-cyan-800"];
const grad = (id: string) => GR[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GR.length];
const first = (p: Person) => (p?.name ?? "The composer").split(" ")[0];
const GENRES = ["Afrobeats", "Amapiano", "House", "Hip-hop", "Drill", "R&B", "Pop", "Soul", "Gospel", "Electronic"];

/** Little static waveform for a card (real playback uses the private preview link). */
function Bars({ id, on }: { id: string; on: boolean }) {
  const seed = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <svg viewBox="0 0 168 40" preserveAspectRatio="none" className="h-9 w-full" aria-hidden="true">
      {Array.from({ length: 56 }, (_, i) => { const h = 18 + Math.round(72 * Math.abs(Math.sin(i * 0.55 + seed) * Math.cos(i * 0.13 + seed * 2))); return <rect key={i} x={i * 3} y={(100 - h) / 5} width="2" height={h / 2.5} rx="1" className={on ? "fill-emerald-600" : "fill-gray-300 dark:fill-zinc-600"} />; })}
    </svg>
  );
}

export default function LibraryClient({ rail }: { rail?: React.ReactNode }) {
  const [d, setD] = useState<Data | null>(null);
  const [part, setPart] = useState("");
  const [genre, setGenre] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("popular");
  const [playing, setPlaying] = useState<string | null>(null);
  const [buy, setBuy] = useState<{ c: Card; kind: "standard" | "exclusive" } | null>(null);
  const [err, setErr] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);

  const load = useCallback(async (f: { part: string; genre: string; q: string; sort: string }) => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    const r = await fetch(`/api/compose/library?${p}`, { cache: "no-store" }).catch(() => null);
    setD(r?.ok ? await r.json() : { ready: false, cards: [], tracks: [], earnings: null });
  }, []);
  useEffect(() => { const t = setTimeout(() => void load({ part, genre, q, sort }), q ? 300 : 0); return () => clearTimeout(t); }, [load, part, genre, q, sort]);
  useEffect(() => () => { audio.current?.pause(); }, []);

  async function toggle(c: Card) {
    setErr("");
    if (playing === c.id) { audio.current?.pause(); setPlaying(null); return; }
    audio.current?.pause();
    const r = await fetch(`/api/compose/library/${c.id}/preview`).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok || !j.url) { setErr(j.error || "Couldn't play this part."); return; }
    const a = new Audio(j.url);
    a.onended = () => setPlaying(null);
    audio.current = a;
    setPlaying(c.id);
    a.play().catch(() => setPlaying(null));
  }

  const top = d ? [...d.cards].sort((a, b) => b.uses - a.uses).filter((c, i, all) => c.uses > 0 && all.findIndex((x) => x.owner?.id === c.owner?.id) === i).slice(0, 3) : [];

  return (
    <>
      <main className="col-span-12 lg:col-span-6 space-y-4 min-w-0">
        <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="library-hero">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Compose Room · Parts library</p>
          <h1 className="text-2xl font-bold mt-1">Parts made by real composers. Use them in your track.</h1>
          <p className="text-emerald-50/90 mt-2 text-sm">Melodies, chords, bass lines, drums and riffs, cleared for use. Pay once, and the composer joins your split sheet, so they&apos;re paid again when your track earns.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/compose" className="px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1" data-testid="offer-my-parts"><Plus className="w-4 h-4" aria-hidden="true" />Offer my parts</Link>
            <Link href="/compose/wanted" className="px-5 py-2.5 rounded-full font-bold border-2 border-white/70 hover:bg-white/10 inline-flex items-center gap-1"><HandCoins className="w-4 h-4" aria-hidden="true" />Parts wanted</Link>
          </div>
        </section>

        <section className={`${card} p-4`}>
          <div className="flex flex-wrap gap-2">
            <label className="flex-1 min-w-[12rem] flex items-center gap-2 rounded-full border border-gray-300 dark:border-zinc-700 px-3 py-2 text-sm">
              <Search className="w-4 h-4 text-gray-400" aria-hidden="true" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search parts" aria-label="Search parts" className="flex-1 bg-transparent outline-none text-gray-900 dark:text-white" data-testid="library-search" />
            </label>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" className="rounded-full border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm font-semibold" data-testid="library-sort">
              <option value="popular">Most used</option><option value="new">Newest</option><option value="price">Lowest price</option>
            </select>
          </div>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Part">
            {[{ id: "", short: "All" }, ...PART_TYPES.filter((p) => p.id !== "full_mix")].map((p) => <button key={p.id} type="button" aria-pressed={part === p.id} onClick={() => setPart(p.id)} className={`rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap ${part === p.id ? "bg-emerald-600 text-white" : "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-200"}`} data-testid="part-filter">{p.short}</button>)}
          </div>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Genre">
            {GENRES.map((g) => <button key={g} type="button" aria-pressed={genre === g} onClick={() => setGenre(genre === g ? "" : g)} className={`rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap ${genre === g ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" : "border-gray-200 dark:border-zinc-700 text-gray-600 dark:text-gray-300"}`}>{g}</button>)}
          </div>
        </section>

        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        {!d ? <div className={`${card} h-40 animate-pulse`} /> : !d.ready ? (
          <p className={`${card} p-4 text-sm text-gray-600`} role="status">The parts library is being set up. Check back soon.</p>
        ) : d.cards.length === 0 ? (
          <div className={`${card} p-6 text-center`} data-testid="library-empty">
            <Layers className="w-8 h-8 mx-auto text-emerald-600" aria-hidden="true" />
            <p className="mt-2 font-semibold text-gray-900 dark:text-white">{part || genre || q ? "No parts match that yet" : "Be the first to offer a part"}</p>
            <p className="text-sm text-gray-500">Open one of your tracks, then choose <b>Offer in library</b> on a part you made.</p>
            <Link href="/compose" className="mt-3 inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">Go to my tracks</Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3" data-testid="library-cards">
            {d.cards.map((c) => (
              <article key={c.id} className={`${card} p-4`} data-testid="library-card">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => toggle(c)} aria-label={playing === c.id ? `Pause ${c.title}` : `Play ${c.title}`} className={`w-12 h-12 rounded-lg bg-gradient-to-br ${grad(c.id)} grid place-items-center shrink-0`} data-testid="library-play">
                    {playing === c.id ? <Pause className="w-5 h-5 text-white fill-white" aria-hidden="true" /> : <Play className="w-5 h-5 text-white fill-white" aria-hidden="true" />}
                  </button>
                  <span className="min-w-0 flex-1"><b className="block truncate text-sm text-gray-900 dark:text-white">{c.title}</b><span className="text-xs text-gray-500 truncate block">by {c.owner?.username ? <Link href={`/u/${c.owner.username}`} className="font-bold text-gray-700 dark:text-gray-300 hover:underline">{c.owner.name}</Link> : <b>{c.owner?.name ?? "a composer"}</b>}{c.pro && <Crown className="inline w-3 h-3 ml-1 text-amber-500" aria-label="Pro member" />}</span></span>
                  <span className="rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold px-2 py-0.5 whitespace-nowrap">{partShort(c.part)}</span>
                </div>
                <div className="mt-2"><Bars id={c.id} on={playing === c.id} /></div>
                <p className="mt-1 text-xs text-gray-500">{[c.genre, c.bpm ? `${c.bpm} BPM` : null, c.key, c.uses ? `used in ${c.uses} track${c.uses === 1 ? "" : "s"}` : "new"].filter(Boolean).join(" · ")}</p>
                {c.mine ? <p className="mt-3 rounded-full bg-gray-100 dark:bg-zinc-800 text-center text-xs font-bold py-2 text-gray-600 dark:text-gray-300">Your part · {gbp(c.pricePence)} per use</p> : (
                  <div className="mt-3 flex items-center gap-2">
                    <button type="button" onClick={() => setBuy({ c, kind: "standard" })} className="flex-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-2" data-testid="use-it">Use it · {gbp(c.pricePence)}</button>
                    {c.exclusivePence && <button type="button" onClick={() => setBuy({ c, kind: "exclusive" })} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-3 py-2" data-testid="use-exclusive">Exclusive {gbp(c.exclusivePence)}</button>}
                  </div>
                )}
                <p className="mt-2 text-[11px] text-gray-500 flex items-center gap-1"><FileSignature className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />{first(c.owner)} joins your split sheet at {pctLabel(c.splitPct)}</p>
              </article>
            ))}
          </div>
        )}
      </main>

      <aside className="col-span-12 lg:col-span-3 space-y-4">
        <section className={`${card} p-4`}>
          <p className={label}>How it works</p>
          <ol className="mt-2 space-y-2 text-sm text-gray-700 dark:text-gray-300">
            {["Composers offer parts with a price", "You pay once to use a part", "It goes straight into your track", "The composer joins your split sheet"].map((s, i) => <li key={s} className="flex gap-2"><span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold grid place-items-center shrink-0">{i + 1}</span>{s}</li>)}
          </ol>
        </section>
        <section className={`${card} p-4`} data-testid="library-earn">
          <p className={label}>Earn from your parts</p>
          {d?.earnings && (d.earnings.uses > 0 || d.earnings.offers > 0) ? (
            <p className="mt-2 text-sm text-gray-700 dark:text-gray-300"><b>{d.earnings.offers}</b> part{d.earnings.offers === 1 ? "" : "s"} on offer · <b>{d.earnings.uses}</b> use{d.earnings.uses === 1 ? "" : "s"} · <b>{gbp(d.earnings.usesPence + d.earnings.takesPence)}</b> earned</p>
          ) : <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">Keep <b>80%</b> of every use, plus your split share each time the track earns.</p>}
          <Link href="/compose" className="mt-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 inline-flex items-center gap-1"><Layers className="w-4 h-4" aria-hidden="true" />Offer my parts</Link>
        </section>
        <section className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-4">
          <p className="text-sm text-amber-900 dark:text-amber-200"><Crown className="w-4 h-4 inline" aria-hidden="true" /> <b>Premium composers</b> pay GRID <b>10%</b> instead of 20%. <Link href="/pro" className="font-bold underline">See Premium</Link></p>
        </section>
        {top.length > 0 && (
          <section className={`${card} p-4`}>
            <p className={label}>Most used composers</p>
            {top.map((c) => <p key={c.id} className="mt-2 text-sm flex items-center gap-2"><span className={`w-7 h-7 rounded-full bg-gradient-to-br ${grad(c.owner?.id ?? c.id)} grid place-items-center text-white text-xs font-bold`}>{(c.owner?.name ?? "?")[0]}</span>{c.owner?.username ? <Link href={`/u/${c.owner.username}`} className="hover:underline">{c.owner.name}</Link> : c.owner?.name}<span className="text-gray-500">· {c.uses} uses</span></p>)}
            <p className="mt-2 text-xs text-gray-500 flex items-center gap-1"><Users className="w-3.5 h-3.5" aria-hidden="true" />Follow them for new parts</p>
          </section>
        )}
        {rail}
      </aside>

      {buy && d && <BuyDialog c={buy.c} initialKind={buy.kind} tracks={d.tracks} onClose={() => setBuy(null)} />}
    </>
  );
}

function BuyDialog({ c, initialKind, tracks, onClose }: { c: Card; initialKind: "standard" | "exclusive"; tracks: Track[]; onClose: () => void }) {
  const [kind, setKind] = useState(initialKind);
  const [songId, setSongId] = useState(tracks[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const price = kind === "exclusive" && c.exclusivePence ? c.exclusivePence : c.pricePence;
  const who = first(c.owner);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  async function pay() {
    setBusy(true); setErr("");
    const r = await fetch(`/api/compose/library/${c.id}/checkout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, songId }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && j.url) { window.location.href = j.url; return; }
    setBusy(false); setErr(j.error || "Couldn't start the payment.");
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={`Use ${c.title}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 shadow-xl" data-testid="buy-dialog">
        <div className="flex items-start justify-between p-5 pb-3">
          <div><p className={label}>Use this part</p><h2 className="text-lg font-bold text-gray-900 dark:text-white">{c.title}</h2><p className="text-sm text-gray-500">{partLabel(c.part)} by {c.owner?.name ?? "a composer"}{c.bpm ? ` · ${c.bpm} BPM` : ""}{c.key ? ` · ${c.key}` : ""}</p></div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button>
        </div>
        <div className="px-5 space-y-2">
          <fieldset className="space-y-2"><legend className="sr-only">Licence</legend>
            <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer ${kind === "standard" ? "border-2 border-emerald-600 bg-emerald-50/60 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
              <input type="radio" name="kind" checked={kind === "standard"} onChange={() => setKind("standard")} className="mt-1 accent-emerald-600" />
              <span className="flex-1"><b className="block text-sm text-gray-900 dark:text-white">Standard use</b><span className="text-xs text-gray-600 dark:text-gray-400">Use it in one track. Others can use it too.</span></span><b className="text-gray-900 dark:text-white">{gbp(c.pricePence)}</b>
            </label>
            {c.exclusivePence && (
              <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer ${kind === "exclusive" ? "border-2 border-emerald-600 bg-emerald-50/60 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                <input type="radio" name="kind" checked={kind === "exclusive"} onChange={() => setKind("exclusive")} className="mt-1 accent-emerald-600" data-testid="kind-exclusive" />
                <span className="flex-1"><b className="block text-sm text-gray-900 dark:text-white">Exclusive</b><span className="text-xs text-gray-600 dark:text-gray-400">Only you. It leaves the library for good.</span></span><b className="text-gray-900 dark:text-white">{gbp(c.exclusivePence)}</b>
              </label>
            )}
          </fieldset>
          {tracks.length ? (
            <label className="block pt-1 text-sm font-bold text-gray-900 dark:text-white">Add it to
              <select value={songId} onChange={(e) => setSongId(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm font-normal" data-testid="buy-track">
                {tracks.map((t) => <option key={t.id} value={t.id}>{[t.title, t.genre, t.bpm ? `${t.bpm} BPM` : null].filter(Boolean).join(" · ")}</option>)}
              </select>
            </label>
          ) : <p className="rounded-lg bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-200" data-testid="buy-no-track">You need a track to add it to. <Link href="/compose" className="font-bold underline">Start a track</Link> first, then come back.</p>}
          <ul className="pt-2 space-y-1.5 text-xs text-gray-600 dark:text-gray-400">
            <li className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />The full-quality file goes straight into your track&apos;s parts</li>
            <li className="flex gap-2"><FileSignature className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" /><span>{who} joins your split sheet at <b>{pctLabel(c.splitPct)}</b> as composer. You both sign it.</span></li>
            <li className="flex gap-2"><BadgePoundSterling className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />When you license or sell the track on GRID, {who}&apos;s share is paid automatically</li>
            <li className="flex gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />GRID keeps the record of your licence to use it</li>
          </ul>
        </div>
        <div className="p-5">
          {err && <p role="alert" className="mb-2 text-sm text-red-600">{err}</p>}
          <button type="button" onClick={pay} disabled={busy || !songId} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 inline-flex justify-center items-center gap-1.5 disabled:opacity-60" data-testid="buy-pay"><Lock className="w-4 h-4" aria-hidden="true" />{busy ? "Opening secure checkout…" : `Pay ${gbp(price)} and add to my track`}</button>
          <p className="mt-2 text-center text-[11px] text-gray-500">Secure payment by Stripe. Most of it goes to {who}; GRID keeps a small fee.</p>
        </div>
      </div>
    </div>
  );
}
