"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgePoundSterling, Check, Circle, ExternalLink, ShieldCheck } from "lucide-react";
import { gbp } from "@/lib/posts/shop";

type Listing = { id: string; status: string; artistName: string; prices: { creator: number | null; commercial: number | null; sync: number | null }; sales: number; myEarnedPence: number; totalPence: number; leadId: string };
type Share = { id: string; name: string; pct: number };
const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const input = "rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-1.5 text-sm text-gray-900 dark:text-white";
const TYPES = [["creator", "Creator", "One online video or podcast"], ["commercial", "Commercial", "One brand campaign, 12 months"], ["sync", "Sync", "One film, TV show or game"]] as const;
const pounds = (p: number | null) => (p === null ? "" : String(p / 100));
const pence = (v: string) => (v.trim() === "" ? null : Math.round(Number(v) * 100));

export default function LicenseTab({ songId, isLead, leadName, stage, sheetSigned, shares, agreementSigned, demos, listing, defaultArtist, onChanged, recordingHint }: {
  songId: string; isLead: boolean; leadName: string; stage: string; sheetSigned: boolean; shares: Share[]; agreementSigned: boolean;
  demos: { id: string; title: string }[]; listing: Listing | null; defaultArtist: string; onChanged: () => void; recordingHint?: string;
}) {
  const [form, setForm] = useState({ artistName: defaultArtist, description: "", demoId: demos[0]?.id ?? "", creator: "29", commercial: "249", sync: "799", confirm: false });
  const [prices, setPrices] = useState({ creator: pounds(listing?.prices.creator ?? null), commercial: pounds(listing?.prices.commercial ?? null), sync: pounds(listing?.prices.sync ?? null) });
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const call = async (method: "POST" | "PATCH", body: unknown, ok: string, path = "publish") => {
    setBusy(path + method); setMsg(null);
    const r = await fetch(`/api/writers/${songId}/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    setMsg({ ok: !!r?.ok, text: r?.ok ? ok : j.error || "Something went wrong." });
    if (r?.ok) onChanged();
  };
  const splitLine = shares.map((s) => `${s.name} ${s.pct}%`).join(", ");

  if (listing) return (
    <section className={`${card} p-5`} data-testid="license-live">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-1.5"><BadgePoundSterling className="w-5 h-5 text-emerald-600" aria-hidden="true" />On GRID Licensing</h2>
        <span className={`text-xs font-bold rounded-full px-2 py-0.5 ${listing.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{listing.status === "active" ? "On sale" : "Paused"}</span>
      </div>
      <p className="mt-1 text-sm flex items-center gap-1 text-gray-700 dark:text-gray-300"><ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />One-stop: every writer signed, so buyers clear it in one go.</p>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3"><span className="text-xs text-gray-600">You&apos;ve earned</span><b className="block text-xl text-gray-900 dark:text-white" data-testid="my-earned">{gbp(listing.myEarnedPence)}</b></div>
        <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3"><span className="text-xs text-gray-600">Licences sold</span><b className="block text-xl text-gray-900 dark:text-white">{listing.sales}</b></div>
        <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3"><span className="text-xs text-gray-600">All writers</span><b className="block text-xl text-gray-900 dark:text-white">{gbp(listing.totalPence)}</b></div>
      </div>
      <p className="mt-3 text-xs text-gray-500">Each sale is split automatically, after GRID&apos;s fee: {splitLine}. Your share goes to your <Link href="/earnings" className="underline">Earnings</Link> balance.</p>
      {listing.status !== "active" && <p className="mt-2 text-sm text-amber-800 bg-amber-50 rounded-lg p-2">Paused. {agreementSigned ? "" : "The split changed: everyone needs to sign a Co-Writing & Split Agreement for the new split before it goes back on sale."}</p>}
      {isLead ? (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase text-gray-500">Prices (£, empty = not offered)</p>
          <div className="mt-2 grid grid-cols-3 gap-2">{TYPES.map(([k, label]) => <label key={k} className="text-xs text-gray-600">{label}<input inputMode="decimal" value={prices[k]} onChange={(e) => setPrices({ ...prices, [k]: e.target.value.replace(/[^0-9.]/g, "") })} className={`${input} mt-1 w-full`} aria-label={`${label} price`} /></label>)}</div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => call("PATCH", { prices: { creator: pence(prices.creator), commercial: pence(prices.commercial), sync: pence(prices.sync) } }, "Prices saved.")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 disabled:opacity-60">Save prices</button>
            {listing.status === "active"
              ? <button type="button" disabled={!!busy} onClick={() => call("PATCH", { status: "paused" }, "Paused. Buyers can't license it until you put it back on sale.")} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2">Pause</button>
              : <button type="button" disabled={!!busy} onClick={() => call("PATCH", { status: "active" }, "Back on sale.")} className="rounded-full border border-emerald-600 text-emerald-700 text-sm font-bold px-4 py-2">Put back on sale</button>}
            <Link href={`/licensing/deal/${listing.id}`} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2 inline-flex items-center gap-1">See the buyer page <ExternalLink className="w-4 h-4" aria-hidden="true" /></Link>
          </div>
        </div>
      ) : <p className="mt-3 text-sm text-gray-500">{leadName} manages the listing as Lead Writer. <Link href={`/licensing/deal/${listing.id}`} className="text-emerald-700 font-bold">See the buyer page</Link></p>}
      {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
    </section>
  );

  const steps = [
    { done: sheetSigned, label: "Everyone signed the split sheet" },
    { done: agreementSigned, label: "Everyone signed a Co-Writing & Split Agreement for it" },
    { done: demos.length > 0, label: recordingHint ?? "A recording is uploaded in Demos & stems" },
  ];
  const ready = steps.every((s) => s.done);
  return (
    <section className={`${card} p-5`} data-testid="license-setup">
      <h2 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-1.5"><BadgePoundSterling className="w-5 h-5 text-emerald-600" aria-hidden="true" />License &amp; earn</h2>
      <p className="text-sm text-gray-500">Put the song on GRID Licensing for creators, brands, film and TV. Each sale is paid to every writer in their share automatically.</p>
      <ul className="mt-4 space-y-2">{steps.map((s) => <li key={s.label} className="flex items-center gap-2 text-sm">{s.done ? <Check className="w-5 h-5 text-emerald-600" aria-hidden="true" /> : <Circle className="w-5 h-5 text-gray-300" aria-hidden="true" />}<span className={s.done ? "text-gray-900 dark:text-white" : "text-gray-500"}>{s.label}</span></li>)}</ul>
      {stage === "splits_agreed" && <button type="button" disabled={!!busy} onClick={() => call("POST", { stage: "registered" }, "Marked as registered.", "stage")} className="mt-3 text-xs font-bold text-emerald-700 hover:underline">I&apos;ve registered the song with my society (e.g. PRS) →</button>}
      {!ready ? <p className="mt-4 text-sm text-gray-500">Finish the steps above to publish.</p> : !isLead ? <p className="mt-4 text-sm text-gray-700 dark:text-gray-300">Ready. {leadName} can publish it as Lead Writer.</p> : (
        <div className="mt-5 space-y-3" data-testid="publish-form">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Artist name buyers will see<input maxLength={120} value={form.artistName} onChange={(e) => setForm({ ...form, artistName: e.target.value })} className={`${input} mt-1 w-full`} /></label>
            <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Recording buyers download<select value={form.demoId} onChange={(e) => setForm({ ...form, demoId: e.target.value })} className={`${input} mt-1 w-full`}>{demos.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select></label>
          </div>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Description (optional)<textarea maxLength={1000} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={`${input} mt-1 w-full`} /></label>
          <div className="grid grid-cols-3 gap-2">{TYPES.map(([k, label, hint]) => <label key={k} className="text-xs text-gray-600">{label} (£)<input inputMode="decimal" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value.replace(/[^0-9.]/g, "") })} className={`${input} mt-1 w-full`} aria-label={`${label} price`} /><span className="block text-[10px] mt-0.5">{hint}</span></label>)}</div>
          <p className="text-xs text-gray-500">Split for every sale: {splitLine}.</p>
          <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300"><input type="checkbox" checked={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.checked })} className="mt-1" />I confirm the writers control this recording, and any samples are cleared.</label>
          <button type="button" disabled={!!busy || !form.confirm} onClick={() => call("POST", { artistName: form.artistName, description: form.description, demoId: form.demoId, prices: { creator: pence(form.creator), commercial: pence(form.commercial), sync: pence(form.sync) }, confirm: form.confirm }, "Published on GRID Licensing.")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-5 py-2 disabled:opacity-50">{busy ? "Publishing…" : "Publish on GRID Licensing"}</button>
        </div>
      )}
      {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
    </section>
  );
}
