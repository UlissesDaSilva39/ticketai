"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Disc3 } from "lucide-react";
import { GENRES } from "@/lib/genres";
import { useMe, displayName } from "@/lib/hooks/useMe";
import { PCT_MAX, PCT_MIN, splitLabel } from "@/lib/remix/terms";
import { Msg, card } from "@/components/remix/bits";

const input = "mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm";
const label = "block text-sm font-semibold text-gray-800 dark:text-gray-200";

export default function NewRemixTrack() {
  const router = useRouter();
  const { me } = useMe();
  const [f, setF] = useState({ title: "", artistName: "", genre: "", bpm: "", key: "", description: "", price: "19", free: false, pct: 50 });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (me) { const n = displayName(me.profile); const t = setTimeout(() => setF((x) => (x.artistName ? x : { ...x, artistName: n })), 0); return () => clearTimeout(t); }
  }, [me]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const stemsPricePence = f.free ? 0 : Math.round(Number(f.price) * 100);
    const r = await fetch("/api/remix/tracks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: f.title, artistName: f.artistName, genre: f.genre, bpm: f.bpm, key: f.key, description: f.description, stemsPricePence, artistPct: f.pct }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && j.id) return router.push(`/remix/track/${j.id}?setup=1`);
    setMsg({ ok: false, text: j.error || "Couldn't save. Try again." });
  }

  return (
    <form onSubmit={submit} className={`${card} p-5 max-w-2xl`} data-testid="new-remix">
      <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2"><Disc3 className="w-6 h-6 text-emerald-600" aria-hidden="true" />Open a track for remixes</h1>
      <p className="text-sm text-gray-500 mt-1">Step 1 of 2: the details. Next you&apos;ll upload a preview and the stems (they stay private until someone buys them).</p>
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className={label}>Track title<input required maxLength={120} value={f.title} onChange={set("title")} className={input} placeholder="e.g. Lagos Nights" /></label>
        <label className={label}>Artist name<input required maxLength={120} value={f.artistName} onChange={set("artistName")} className={input} /></label>
        <label className={label}>Genre
          <select value={f.genre} onChange={set("genre")} className={input}><option value="">Choose…</option>{GENRES.map((g) => <option key={g.slug} value={g.name}>{g.name}</option>)}</select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>BPM<input inputMode="numeric" value={f.bpm} onChange={set("bpm")} className={input} placeholder="104" /></label>
          <label className={label}>Key<input maxLength={12} value={f.key} onChange={set("key")} className={input} placeholder="A minor" /></label>
        </div>
      </div>
      <label className={`${label} mt-3`}>About the track (optional)<textarea maxLength={1000} rows={3} value={f.description} onChange={set("description")} className={input} placeholder="What you'd love remixers to do with it" /></label>

      <fieldset className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-4">
        <legend className="sr-only">Price and split</legend>
        <div className="flex flex-wrap items-end gap-4">
          <label className={label}>Stems price (£)
            <input disabled={f.free} inputMode="decimal" value={f.free ? "0" : f.price} onChange={set("price")} className={`${input} w-32`} aria-describedby="price-help" />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold pb-2"><input type="checkbox" checked={f.free} onChange={(e) => setF({ ...f, free: e.target.checked })} className="w-4 h-4 accent-emerald-600" />Free stems (more remixes, more reach)</label>
        </div>
        <p id="price-help" className="text-xs text-gray-600 dark:text-gray-400 mt-1">£1 to £500. You keep the price; remixers see it with GRID&apos;s fee included (10%, or 5% with Premium).</p>
        <label className={`${label} mt-4`}>Split of official remix sales: <b className="text-emerald-700 dark:text-emerald-400">you {f.pct}% / remixer {100 - f.pct}%</b>
          <input type="range" min={PCT_MIN} max={PCT_MAX} step={5} value={f.pct} onChange={(e) => setF({ ...f, pct: Number(e.target.value) })} className="mt-2 w-full accent-emerald-600" aria-valuetext={splitLabel(f.pct)} />
        </label>
        <p className="text-xs text-gray-600 dark:text-gray-400">50 / 50 is the most popular. This is locked once someone buys the stems.</p>
      </fieldset>

      <Msg m={msg} />
      <div className="mt-4 flex gap-3">
        <button type="submit" disabled={busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2.5 disabled:opacity-60">{busy ? "Saving…" : "Next: upload stems"}</button>
      </div>
    </form>
  );
}
