"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Plus, X } from "lucide-react";
import BriefCard, { type BriefRow } from "@/components/writers/BriefCard";
import { BRIEF_TERMS, USE_TYPES } from "@/lib/writers/briefs";

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const input = "rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-gray-900 dark:text-white";

export default function BriefsBoard() {
  const router = useRouter();
  const [d, setD] = useState<{ ready: boolean; briefs: BriefRow[]; mine: BriefRow[] } | null>(null);
  const [posting, setPosting] = useState(false);
  const [f, setF] = useState({ title: "", company: "", description: "", useType: "sync", budgetMin: "", budgetMax: "", genres: "", deadline: "", acceptTerms: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = useCallback(async () => { const r = await fetch("/api/writers/briefs", { cache: "no-store" }).catch(() => null); setD(r?.ok ? await r.json() : { ready: false, briefs: [], mine: [] }); }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  async function post(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const pence = (v: string) => (v.trim() ? Math.round(Number(v) * 100) : null);
    const r = await fetch("/api/writers/briefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, budgetMin: pence(f.budgetMin), budgetMax: pence(f.budgetMax), genres: f.genres }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && j.id) router.push(`/writers/briefs/${j.id}`); else setErr(j.error || "Couldn't post the brief.");
  }
  return (
    <>
      <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="briefs-hero">
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Writers Room · Briefs</p>
        <h1 className="text-2xl font-bold mt-1 flex items-center gap-2"><Clapperboard className="w-6 h-6" aria-hidden="true" />Music wanted</h1>
        <p className="text-emerald-50/90 mt-2 text-sm">Film, TV, brands and artists post what they need. Writers pitch songs from their Writers Room, and buyers license them on GRID so every writer is paid their share.</p>
        <button type="button" onClick={() => setPosting(true)} className="mt-4 px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1"><Plus className="w-4 h-4" aria-hidden="true" />Post a brief for free</button>
      </section>
      {d && !d.ready && <p className={`${card} p-4 text-sm text-gray-600`}>Briefs are being set up. Check back soon.</p>}
      {d && d.mine.length > 0 && (
        <section className={`${card} p-4`} data-testid="my-briefs"><h2 className="font-bold text-gray-900 dark:text-white">Your briefs</h2><div className="mt-2 space-y-2">{d.mine.map((b) => <BriefCard key={b.id} b={b} mine />)}</div></section>
      )}
      <section className={`${card} p-4`} data-testid="open-briefs">
        <h2 className="font-bold text-gray-900 dark:text-white">Open briefs</h2>
        {!d ? <div className="mt-3 h-24 rounded-xl bg-gray-50 dark:bg-zinc-800 animate-pulse" /> : d.briefs.length === 0 ? <p className="mt-2 text-sm text-gray-500">No open briefs right now. Check back soon, or post one if you need music.</p> : <div className="mt-2 space-y-2">{d.briefs.map((b) => <BriefCard key={b.id} b={b} />)}</div>}
      </section>
      {posting && (
        <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="post-brief-title">
          <form onSubmit={post} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 p-5 space-y-3" data-testid="brief-form">
            <div className="flex items-center justify-between"><h2 id="post-brief-title" className="text-lg font-bold text-gray-900 dark:text-white">Post a brief</h2><button type="button" onClick={() => setPosting(false)} aria-label="Close" className="text-gray-400"><X className="w-5 h-5" /></button></div>
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">What do you need?<input required maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Emotional piano cue for a drama series" className={`${input} mt-1 w-full`} /></label>
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Company or project (optional)<input maxLength={120} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} className={`${input} mt-1 w-full`} /></label>
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Details<textarea required maxLength={3000} rows={4} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Mood, tempo, references, length, where it will be used…" className={`${input} mt-1 w-full`} /></label>
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">What it&apos;s for<select value={f.useType} onChange={(e) => setF({ ...f, useType: e.target.value })} className={`${input} mt-1 w-full`}>{USE_TYPES.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}</select></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Budget from (£)<input inputMode="decimal" value={f.budgetMin} onChange={(e) => setF({ ...f, budgetMin: e.target.value.replace(/[^0-9.]/g, "") })} className={`${input} mt-1 w-full`} /></label>
              <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Budget to (£)<input inputMode="decimal" value={f.budgetMax} onChange={(e) => setF({ ...f, budgetMax: e.target.value.replace(/[^0-9.]/g, "") })} className={`${input} mt-1 w-full`} /></label>
              <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Genres (comma separated)<input maxLength={160} value={f.genres} onChange={(e) => setF({ ...f, genres: e.target.value })} className={`${input} mt-1 w-full`} /></label>
              <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Deadline<input type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} className={`${input} mt-1 w-full`} /></label>
            </div>
            <div className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 text-xs text-gray-600 dark:text-gray-300"><b className="block text-gray-800 dark:text-gray-100 mb-1">Pitch terms</b><ul className="list-disc pl-4 space-y-0.5">{BRIEF_TERMS.map((t) => <li key={t}>{t}</li>)}</ul></div>
            <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300"><input type="checkbox" checked={f.acceptTerms} onChange={(e) => setF({ ...f, acceptTerms: e.target.checked })} className="mt-1" />I agree to the pitch terms.</label>
            {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
            <button type="submit" disabled={busy || !f.acceptTerms} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-50">{busy ? "Posting…" : "Post brief"}</button>
          </form>
        </div>
      )}
    </>
  );
}
