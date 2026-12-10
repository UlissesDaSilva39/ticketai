"use client";

// Compose Room: offer your own parts in the parts library (price per use, exclusive price, split share),
// and see what they've earned. Only parts you made yourself can be offered.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { HandCoins, Layers, Sparkles } from "lucide-react";
import { SPLIT_OPTIONS, composerEarn, gbp } from "@/lib/compose/library-core";
import { partLabel } from "@/lib/compose/core";

type Part = { id: string; part: string; title: string; by: { id: string } | null };
type Offer = { id: string; partId: string; pricePence: number; exclusivePence: number | null; splitPct: number; status: string; uses: number };
type Data = { offers: Offer[]; earnings: { uses: number; usesPence: number; takes: number; takesPence: number } | null; feeRate: number };

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const input = "mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-1.5 text-sm text-gray-900 dark:text-white";
const pounds = (p: number | null) => (p === null ? "" : (p / 100).toFixed(2));

export default function LibraryOffers({ songId, meId, parts }: { songId: string; meId: string; parts: Part[] }) {
  const mine = parts.filter((p) => p.by?.id === meId && p.part !== "full_mix");
  const [d, setD] = useState<Data | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/compose/${songId}/offers`, { cache: "no-store" }).catch(() => null);
    setD(r?.ok ? await r.json() : { offers: [], earnings: null, feeRate: 0.2 });
  }, [songId]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  if (!mine.length || !d) return null;
  const e = d.earnings;
  return (
    <section className={`${card} p-4`} data-testid="library-offers">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Layers className="w-4 h-4 text-emerald-600" aria-hidden="true" />Earn from your parts</h2>
        <Link href="/compose/library" className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Open the parts library</Link>
      </div>
      <p className="text-xs text-gray-500 mt-0.5">Offer a part you made for other producers to use. Only that part is shared: this track stays private.</p>
      <ul className="mt-3 space-y-2">
        {mine.map((p) => {
          const o = d.offers.find((x) => x.partId === p.id);
          const live = o?.status === "open";
          return (
            <li key={p.id} className={`rounded-xl border p-3 ${live ? "border-emerald-300 dark:border-emerald-800" : "border-gray-100 dark:border-zinc-800"}`} data-testid="offer-row">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1 min-w-0 text-sm"><b className="block truncate text-gray-900 dark:text-white">{p.title}</b><span className="text-xs text-gray-500">{partLabel(p.part)}{o && o.uses ? ` · used in ${o.uses} track${o.uses === 1 ? "" : "s"}` : ""}</span></span>
                {o?.status === "sold_exclusive" ? <span className="rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 text-[11px] font-bold px-2.5 py-1">Sold exclusively</span>
                  : live ? <button type="button" onClick={() => setOpen(open === p.id ? null : p.id)} className="rounded-full bg-emerald-600 text-white text-[11px] font-bold px-2.5 py-1 inline-flex items-center gap-1" data-testid="offer-live"><Sparkles className="w-3 h-3" aria-hidden="true" />Open for use · {gbp(o.pricePence)}</button>
                  : <button type="button" onClick={() => setOpen(open === p.id ? null : p.id)} className="rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-3 py-1.5" data-testid="offer-open">Offer in library</button>}
              </div>
              {open === p.id && o?.status !== "sold_exclusive" && <OfferForm songId={songId} part={p} offer={o ?? null} feeRate={d.feeRate} onDone={() => { setOpen(null); void load(); }} />}
            </li>
          );
        })}
      </ul>
      {e && (e.uses > 0 || e.takes > 0) && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center" data-testid="library-earnings">
          <div className="rounded-lg bg-[#f4f2ee] dark:bg-zinc-800 py-2"><b className="block text-lg text-gray-900 dark:text-white">{e.uses}</b><span className="text-xs text-gray-500">uses</span></div>
          <div className="rounded-lg bg-[#f4f2ee] dark:bg-zinc-800 py-2"><b className="block text-lg text-gray-900 dark:text-white">{gbp(e.usesPence)}</b><span className="text-xs text-gray-500">from uses</span></div>
          <div className="rounded-lg bg-[#f4f2ee] dark:bg-zinc-800 py-2"><b className="block text-lg text-gray-900 dark:text-white">{gbp(e.takesPence)}</b><span className="text-xs text-gray-500">from Parts wanted</span></div>
        </div>
      )}
      <p className="mt-3 text-xs text-gray-500 flex items-center gap-1"><HandCoins className="w-3.5 h-3.5" aria-hidden="true" />Paid into your GRID balance (see Earnings). You also join each new track&apos;s split sheet.</p>
    </section>
  );
}

function OfferForm({ songId, part, offer, feeRate, onDone }: { songId: string; part: Part; offer: Offer | null; feeRate: number; onDone: () => void }) {
  const [price, setPrice] = useState(offer ? pounds(offer.pricePence) : "4.99");
  const [exclusive, setExclusive] = useState(offer ? pounds(offer.exclusivePence) : "49.00");
  const [split, setSplit] = useState(offer?.splitPct ?? 5);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pricePence = Math.round(Number(price) * 100) || 0;
  async function save() {
    setBusy(true); setErr("");
    const r = await fetch(`/api/compose/${songId}/parts/${part.id}/offer`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ price, exclusive: exclusive.trim() || null, split }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok) onDone(); else setErr(j.error || "Couldn't save.");
  }
  async function close() {
    if (!offer) return;
    setBusy(true);
    await fetch(`/api/compose/${songId}/parts/${part.id}/offer`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId: offer.id }) }).catch(() => null);
    setBusy(false); onDone();
  }
  return (
    <div className="mt-3 rounded-lg bg-[#f4f2ee] dark:bg-zinc-800/60 p-3 grid sm:grid-cols-3 gap-3 text-sm" data-testid="offer-form">
      <label className="block"><span className="text-xs font-bold text-gray-600 dark:text-gray-300">Price per use (£)</span><input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className={input} data-testid="offer-price" /></label>
      <label className="block"><span className="text-xs font-bold text-gray-600 dark:text-gray-300">Exclusive (£, optional)</span><input value={exclusive} onChange={(e) => setExclusive(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" placeholder="Leave empty for none" className={input} data-testid="offer-exclusive" /></label>
      <label className="block"><span className="text-xs font-bold text-gray-600 dark:text-gray-300">Your split share</span><select value={split} onChange={(e) => setSplit(Number(e.target.value))} className={input} data-testid="offer-split">{SPLIT_OPTIONS.map((s) => <option key={s} value={s}>{s}%</option>)}</select></label>
      <p className="sm:col-span-3 text-xs text-gray-600 dark:text-gray-400" data-testid="offer-explain">You keep <b>{gbp(Math.max(0, composerEarn(pricePence, feeRate)))}</b> of every {gbp(pricePence)} use (GRID keeps {Math.round(feeRate * 100)}%), and get <b>{split}%</b> of what each new track earns on GRID.</p>
      {err && <p role="alert" className="sm:col-span-3 text-xs text-red-600">{err}</p>}
      <div className="sm:col-span-3 flex flex-wrap gap-2">
        <button type="button" onClick={save} disabled={busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2 disabled:opacity-60" data-testid="offer-save">{busy ? "Saving…" : offer?.status === "open" ? "Save changes" : "Put it in the library"}</button>
        {offer?.status === "open" && <button type="button" onClick={close} disabled={busy} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-4 py-2" data-testid="offer-close">Take out of library</button>}
      </div>
    </div>
  );
}
