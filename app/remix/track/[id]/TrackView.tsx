"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, CheckCircle2, Clock, Download, Layers, Lock, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { gbp } from "@/lib/posts/shop";
import { gbpWhole, remixTerms } from "@/lib/remix/terms";
import { Msg, PlayCover, card } from "@/components/remix/bits";

type Person = { id: string; name: string } | null;
type Track = { id: string; title: string; artistName: string; owner: Person; genre: string | null; bpm: number | null; songKey: string | null; description: string | null; coverUrl: string | null; stemsPricePence: number; stemsBuyerPence?: number; artistPct: number; status: string; stems: number; remixes: number; sales: number; hasPreview: boolean };
type Official = { id: string; title: string; genre: string | null; bpm: number | null; remixer: Person; listingId: string | null; earned: number | null; playUrl: string | null };
type Pending = { id: string; title: string; genre: string | null; bpm: number | null; remixer: Person; createdAt: string; playUrl: string | null };
type Data = { track: Track; isOwner: boolean; bought: boolean; purchaseId?: string | null; termsVersion: string; previewUrl: string | null; stems: { id: string; name: string; ext: string }[]; official: Official[]; pending: Pending[]; mySubs: { id: string; title: string; status: string }[]; earnings: { stemsPence: number; remixPence: number; sales: number } | null };
type M = { ok: boolean; text: string } | null;

const input = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm";
const post = (url: string, body: unknown, method = "POST") => fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);

async function uploadFile(trackId: string, kind: "preview" | "stem" | "remix", file: File): Promise<{ path?: string; error?: string }> {
  const r = await post(`/api/remix/tracks/${trackId}/upload-url`, { kind, contentType: file.type || (file.name.endsWith(".zip") ? "application/zip" : ""), size: file.size });
  const t = r ? await r.json().catch(() => ({})) : {};
  if (!r?.ok) return { error: t.error || "Couldn't start the upload." };
  const { error } = await createClient().storage.from(t.bucket).uploadToSignedUrl(t.path, t.token, file, { contentType: file.type || "application/octet-stream" });
  return error ? { error: "The upload failed. Try again." } : { path: t.path };
}

export default function TrackView({ id }: { id: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [d, setD] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  const [note, setNote] = useState<M>(null);
  const confirmed = useRef(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/remix/tracks/${id}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json()); else setMissing(true);
  }, [id]);
  useEffect(() => {
    const sid = sp.get("session_id");
    const t = setTimeout(async () => {
      if (sid && !confirmed.current) {
        confirmed.current = true;
        const r = await post("/api/remix/confirm", { sessionId: sid });
        const j = r ? await r.json().catch(() => ({})) : {};
        setNote(j.paid ? { ok: true, text: "Payment received. Your stems are ready to download." } : { ok: false, text: "We're still confirming your payment. Refresh in a minute." });
        router.replace(`/remix/track/${id}`);
      } else if (sp.get("cancelled")) setNote({ ok: false, text: "Payment cancelled. You haven't been charged." });
      await load();
    }, 0);
    return () => clearTimeout(t);
  }, [id, load, router, sp]);

  if (missing) return <p className={`${card} p-6 text-sm text-gray-600`}>This track isn&apos;t available. <Link href="/remix" className="font-bold text-emerald-700">Browse tracks open for remixes</Link></p>;
  if (!d) return <div className={`${card} h-48 animate-pulse`} />;
  const t = d.track;
  const artist = t.owner?.name ?? t.artistName;
  const open = t.status === "open";
  const remixerPct = 100 - t.artistPct;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-5 sm:p-6 flex flex-wrap items-center gap-5" data-testid="track-hero">
        <PlayCover id={t.id} url={d.previewUrl} cover={t.coverUrl} label={`${t.title} preview`} size="w-24 h-24 sm:w-32 sm:h-32" round="rounded-2xl" />
        <div className="flex-1 min-w-[12rem]">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">{open ? "Open for remixes" : t.status === "draft" ? "Draft: only you can see this" : "Closed for remixes"}</p>
          <h1 className="text-2xl sm:text-3xl font-bold">{t.title}</h1>
          <p className="text-emerald-50/90 text-sm mt-1">{[t.artistName, t.genre, t.bpm ? `${t.bpm} BPM` : null, t.songKey].filter(Boolean).join(" · ")}</p>
          <p className="text-emerald-50/90 text-sm mt-1">{t.remixes} official remix{t.remixes === 1 ? "" : "es"} · {t.sales} producer{t.sales === 1 ? "" : "s"} got the stems</p>
        </div>
        <div className="text-right">
          <b className="block text-3xl">{t.stemsPricePence ? gbpWhole(t.stemsBuyerPence ?? t.stemsPricePence) : "Free"}</b>{t.stemsPricePence > 0 && <span className="block text-xs opacity-80">incl. GRID fee</span>}
          <span className="block text-xs text-emerald-100">stems + remix licence</span>
          {d.isOwner ? <span className="mt-2 inline-block rounded-full bg-white/15 px-4 py-2 text-sm font-bold">Your track</span>
            : d.bought ? <><span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white text-emerald-800 px-4 py-2 text-sm font-bold"><Check className="w-4 h-4" aria-hidden="true" />You have the stems</span>{d.purchaseId && <Link href={`/problems/new?kind=stems&id=${d.purchaseId}`} className="mt-2 block text-xs text-emerald-100 underline">Report a problem</Link>}</>
            : open ? <a href="#get" className="mt-2 inline-block rounded-full bg-white text-emerald-800 hover:bg-emerald-50 px-5 py-2.5 font-bold">{t.stemsPricePence ? "Buy stems" : "Get free stems"}</a> : null}
        </div>
      </section>
      <Msg m={note} />

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-7 space-y-4 min-w-0">
          {d.isOwner && <OwnerSetup d={d} reload={load} />}

          <section className={`${card} p-5`} data-testid="what-you-get">
            <h2 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-2"><Layers className="w-5 h-5 text-emerald-600" aria-hidden="true" />What you get</h2>
            {d.stems.length === 0 ? <p className="mt-2 text-sm text-gray-500">No stems uploaded yet.</p> : (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {d.stems.map((s) => (d.bought
                  ? <a key={s.id} href={`/api/remix/tracks/${t.id}/download?stem=${s.id}`} className="flex items-center gap-2 rounded-lg bg-gray-50 dark:bg-zinc-800 px-3 py-2 text-sm hover:bg-emerald-50 dark:hover:bg-emerald-900/20" data-testid="stem-download"><Download className="w-4 h-4 text-emerald-600" aria-hidden="true" /><span className="flex-1 truncate">{s.name}</span><span className="text-xs text-gray-400">{s.ext}</span></a>
                  : <span key={s.id} className="flex items-center gap-2 rounded-lg bg-gray-50 dark:bg-zinc-800 px-3 py-2 text-sm" data-testid="stem-locked"><Lock className="w-4 h-4 text-gray-400" aria-hidden="true" /><span className="flex-1 truncate">{s.name}</span><span className="text-xs text-gray-400">{s.ext}</span></span>))}
              </div>
            )}
            {t.description && <p className="mt-4 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">{t.description}</p>}
            <h3 className="mt-4 font-bold text-gray-900 dark:text-white">Remix terms (GRID Remix Licence)</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-gray-700 dark:text-gray-300">
              {["Make as many remixes as you like for this track", `Submit your remix here for ${artist} to approve`, "Approved remixes become official and can be licensed on GRID", `Every licence of an official remix is split: ${artist} ${t.artistPct}%, you ${remixerPct}%`, "Don't release it elsewhere without approval"].map((x) => <li key={x} className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />{x}</li>)}
            </ul>
            <p className="mt-3 text-xs text-gray-500 flex items-center gap-1"><ShieldCheck className="w-4 h-4" aria-hidden="true" />Paid through GRID. Stems download straight after payment.</p>
          </section>

          <section className={`${card} p-5`} data-testid="official-list">
            <h2 className="font-bold text-lg text-gray-900 dark:text-white">Official remixes ({d.official.length})</h2>
            {d.official.length === 0 ? <p className="mt-2 text-sm text-gray-500">No official remixes yet.{!d.isOwner && open ? " Yours could be the first." : ""}</p> : d.official.map((o) => (
              <div key={o.id} className="mt-3 rounded-xl border border-gray-100 dark:border-zinc-800 p-3 flex items-center gap-3">
                <PlayCover id={o.id} url={o.playUrl} label={o.title} size="w-12 h-12" />
                <span className="flex-1 min-w-0"><b className="block text-gray-900 dark:text-white truncate">{o.title}</b><span className="text-xs text-gray-500">{[o.remixer?.name, o.genre, o.bpm ? `${o.bpm} BPM` : null, o.earned !== null ? `${gbp(o.earned)} earned` : null].filter(Boolean).join(" · ")}</span></span>
                {o.listingId && <Link href={`/licensing/deal/${o.listingId}`} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5">License</Link>}
              </div>
            ))}
          </section>
        </div>

        <div className="col-span-12 lg:col-span-5 space-y-4">
          {!d.isOwner && !d.bought && open && <GetStems d={d} artist={artist} onDone={(m) => { setNote(m); void load(); }} />}
          {!d.isOwner && d.bought && <Submit d={d} artist={artist} reload={load} />}
          {d.isOwner && <Approvals d={d} reload={load} />}
          {d.isOwner && d.earnings && (
            <section className={`${card} p-5`} data-testid="track-earnings">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">Earnings from this track</h2>
              <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg bg-emerald-50 dark:bg-emerald-900/20 p-3"><span className="text-sm text-gray-600 dark:text-gray-300">Stem sales</span><b className="block text-xl text-gray-900 dark:text-white">{gbp(d.earnings.stemsPence)}</b></div>
                <div className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-3"><span className="text-sm text-gray-600 dark:text-gray-300">Remix licences</span><b className="block text-xl text-gray-900 dark:text-white">{gbp(d.earnings.remixPence)}</b></div>
              </div>
              <p className="mt-2 text-xs text-gray-500 flex items-center gap-1"><Clock className="w-3.5 h-3.5" aria-hidden="true" />Paid into your <Link href="/earnings" className="font-bold text-emerald-700 dark:text-emerald-400">Earnings</Link> balance</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function OwnerSetup({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const t = d.track;
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<M>(null);
  const [stemName, setStemName] = useState("");
  async function upload(kind: "preview" | "stem", file: File) {
    setBusy(kind); setMsg(null);
    const u = await uploadFile(t.id, kind, file);
    if (!u.path) { setBusy(""); return setMsg({ ok: false, text: u.error ?? "Upload failed." }); }
    const r = await post(`/api/remix/tracks/${t.id}/files`, { kind, path: u.path, name: stemName.trim() || file.name.replace(/\.[^.]+$/, "") });
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) return setMsg({ ok: false, text: j.error || "Couldn't save the file." });
    setStemName(""); setMsg({ ok: true, text: kind === "preview" ? "Preview uploaded." : "Stem uploaded. It stays private until someone buys the stems." });
    await reload();
  }
  async function removeStem(stemId: string) {
    setBusy(stemId);
    const r = await fetch(`/api/remix/tracks/${t.id}/files?stem=${stemId}`, { method: "DELETE" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) setMsg({ ok: false, text: j.error || "Couldn't remove it." }); else await reload();
  }
  async function setStatus(status: "open" | "closed") {
    setBusy("status"); setMsg(null);
    const r = await post(`/api/remix/tracks/${t.id}`, { status }, "PATCH");
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) return setMsg({ ok: false, text: j.error || "Couldn't save." });
    setMsg({ ok: true, text: status === "open" ? "Your track is open for remixes. Share it in a post so producers see it." : "Closed. Nobody new can buy the stems." });
    await reload();
  }
  const file = "block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-emerald-600 file:text-white file:font-bold file:px-4 file:py-2 file:cursor-pointer";
  return (
    <section className={`${card} p-5 border-emerald-300`} data-testid="owner-setup">
      <h2 className="font-bold text-lg text-gray-900 dark:text-white">{t.status === "draft" ? "Step 2 of 2: upload and open" : "Manage your track"}</h2>
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-1">{t.hasPreview && <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />}Preview (what remixers hear first)</p>
          <label className="mt-1 block"><span className="sr-only">Upload preview</span><input type="file" accept="audio/*" disabled={!!busy} className={file} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload("preview", f); e.target.value = ""; }} data-testid="preview-input" /></label>
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">Add a stem (WAV, MP3 or ZIP)</p>
          <input value={stemName} onChange={(e) => setStemName(e.target.value)} maxLength={80} placeholder="Name, e.g. Drums" className={`${input} mt-1`} aria-label="Stem name" />
          <label className="mt-2 block"><span className="sr-only">Upload stem</span><input type="file" accept="audio/*,.zip" disabled={!!busy} className={file} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload("stem", f); e.target.value = ""; }} data-testid="stem-input" /></label>
        </div>
      </div>
      {d.stems.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">{d.stems.map((s) => <li key={s.id} className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-zinc-800 pl-3 pr-1 py-1 text-xs font-semibold">{s.name}<button type="button" onClick={() => removeStem(s.id)} disabled={!!busy} aria-label={`Remove ${s.name}`} className="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-zinc-700"><Trash2 className="w-3.5 h-3.5" aria-hidden="true" /></button></li>)}</ul>
      )}
      {busy && <p className="mt-2 text-sm text-gray-500" role="status">Working…</p>}
      <Msg m={msg} />
      <div className="mt-4 flex flex-wrap gap-2">
        {t.status !== "open" ? <button type="button" disabled={!!busy} onClick={() => setStatus("open")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 disabled:opacity-60" data-testid="open-btn">Open for remixes</button>
          : <>
            <Link href={`/home?compose=remix&item=${t.id}`} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2">Share in a post</Link>
            <button type="button" disabled={!!busy} onClick={() => setStatus("closed")} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-5 py-2 disabled:opacity-60">Close for remixes</button>
          </>}
      </div>
    </section>
  );
}

function GetStems({ d, artist, onDone }: { d: Data; artist: string; onDone: (m: M) => void }) {
  const t = d.track;
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<M>(null);
  async function go() {
    setBusy(true); setMsg(null);
    const r = await post(`/api/remix/tracks/${t.id}/checkout`, { legalName: name, agreed, termsVersion: d.termsVersion });
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && j.url) { window.location.href = j.url; return; }
    setBusy(false);
    if (r?.ok && j.paid) return onDone({ ok: true, text: "The stems are yours. Download them below and start remixing." });
    setMsg({ ok: false, text: j.error || "Couldn't start. Try again." });
  }
  const preview = remixTerms({ trackTitle: t.title, artistName: t.artistName, licensorName: artist, remixerName: name.trim() || "[your name]", stemsPricePence: t.stemsPricePence, artistPct: t.artistPct, date: new Date().toISOString().slice(0, 10) });
  return (
    <section id="get" className={`${card} p-5 scroll-mt-20`} data-testid="get-stems">
      <h2 className="font-bold text-lg text-gray-900 dark:text-white">{t.stemsPricePence ? `Buy the stems · ${gbpWhole(t.stemsBuyerPence ?? t.stemsPricePence)}` : "Get the free stems"}</h2>
      <p className="text-sm text-gray-500">Includes the GRID Remix Licence. {t.stemsPricePence ? `Price includes GRID's fee (${gbpWhole((t.stemsBuyerPence ?? t.stemsPricePence) - t.stemsPricePence)}).` : ""}</p>
      <label className="mt-3 block text-sm font-semibold">Your full name (to sign the licence)<input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} className={`${input} mt-1`} autoComplete="name" /></label>
      <button type="button" onClick={() => setShow(!show)} className="mt-2 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">{show ? "Hide" : "Read"} the full Remix Licence</button>
      {show && <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 text-xs text-gray-700 dark:text-gray-300" data-testid="terms-text">{preview}</pre>}
      <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 w-4 h-4 accent-emerald-600" />I accept the GRID Remix Licence ({d.termsVersion}) and will only release remixes that {artist} approves.</label>
      <Msg m={msg} />
      <button type="button" disabled={busy || !agreed || name.trim().length < 2} onClick={go} className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-60" data-testid="buy-stems">{busy ? "Please wait…" : t.stemsPricePence ? "Buy stems" : "Get free stems"}</button>
    </section>
  );
}

function Submit({ d, artist, reload }: { d: Data; artist: string; reload: () => Promise<void> }) {
  const t = d.track;
  const [title, setTitle] = useState("");
  const [fileObj, setFileObj] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<M>(null);
  async function send() {
    if (!fileObj) return setMsg({ ok: false, text: "Choose your remix file." });
    setBusy(true); setMsg(null);
    const u = await uploadFile(t.id, "remix", fileObj);
    if (!u.path) { setBusy(false); return setMsg({ ok: false, text: u.error ?? "Upload failed." }); }
    const r = await post(`/api/remix/tracks/${t.id}/submissions`, { title, path: u.path });
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: j.error || "Couldn't send it." });
    setTitle(""); setFileObj(null); setMsg({ ok: true, text: `Sent. ${artist} will listen and decide.` });
    await reload();
  }
  const STATUS: Record<string, string> = { pending: "Waiting for approval", approved: "Official remix", declined: "Not approved" };
  return (
    <section className={`${card} p-5`} data-testid="submit-remix">
      <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">You have the stems<Check className="w-3.5 h-3.5" aria-hidden="true" /></p>
      {t.status === "open" ? (
        <>
          <h2 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-2"><Upload className="w-5 h-5" aria-hidden="true" />Submit your remix</h2>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder={`Remix title, e.g. ${t.title} (Your Name Remix)`} className={`${input} mt-3`} aria-label="Remix title" />
          <label className="mt-2 block rounded-lg border-2 border-dashed border-gray-300 dark:border-zinc-700 p-4 text-center text-sm text-gray-600 dark:text-gray-400 cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800">
            {fileObj ? fileObj.name : "Upload your remix (WAV or MP3)"}
            <input type="file" accept="audio/*" className="sr-only" onChange={(e) => setFileObj(e.target.files?.[0] ?? null)} data-testid="remix-input" />
          </label>
          <Msg m={msg} />
          <button type="button" disabled={busy || title.trim().length < 2 || !fileObj} onClick={send} className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-60" data-testid="send-remix">{busy ? "Uploading…" : `Send to ${artist} for approval`}</button>
        </>
      ) : <p className="mt-2 text-sm text-gray-500">This track is closed for new remixes.</p>}
      {d.mySubs.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm">{d.mySubs.map((s) => <li key={s.id} className="flex justify-between gap-2"><span className="truncate">{s.title}</span><span className={`text-xs font-bold ${s.status === "approved" ? "text-emerald-700" : s.status === "declined" ? "text-gray-500" : "text-amber-700"}`}>{STATUS[s.status] ?? s.status}</span></li>)}</ul>
      )}
    </section>
  );
}

function Approvals({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<M>(null);
  const [prices, setPrices] = useState({ creator: "29", commercial: "99", sync: "" });
  async function decide(sid: string, action: "approve" | "decline") {
    setBusy(sid); setMsg(null);
    const pence = (v: string) => (v.trim() === "" ? null : Math.round(Number(v) * 100));
    const r = await post(`/api/remix/submissions/${sid}`, { action, prices: { creator: pence(prices.creator), commercial: pence(prices.commercial), sync: pence(prices.sync) } }, "PATCH");
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) return setMsg({ ok: false, text: j.error || "Couldn't save." });
    setMsg({ ok: true, text: action === "approve" ? "Approved. It's now an official remix on GRID Licensing." : "Declined. The remixer has been told." });
    await reload();
  }
  return (
    <section className={`${card} p-5`} data-testid="approvals">
      <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">Waiting for your approval ({d.pending.length})</h2>
      {d.pending.length === 0 ? <p className="mt-2 text-sm text-gray-500">No remixes waiting. When producers send remixes, you&apos;ll hear them here.</p> : (
        <>
          <details className="mt-2 text-xs text-gray-600 dark:text-gray-400">
            <summary className="cursor-pointer font-semibold">Licence prices for approved remixes: Creator £{prices.creator || "-"} · Commercial £{prices.commercial || "-"}{prices.sync ? ` · Sync £${prices.sync}` : ""}</summary>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(["creator", "commercial", "sync"] as const).map((k) => <label key={k} className="capitalize">{k} £<input inputMode="decimal" value={prices[k]} onChange={(e) => setPrices({ ...prices, [k]: e.target.value })} className={`${input} mt-1`} placeholder="off" /></label>)}
            </div>
          </details>
          {d.pending.map((p) => (
            <div key={p.id} className="mt-3 rounded-xl border border-amber-300 bg-amber-50/60 dark:bg-amber-900/10 p-3" data-testid="pending-remix">
              <b className="block text-gray-900 dark:text-white">{p.title}</b>
              <span className="text-xs text-gray-500">by {p.remixer?.name ?? "a producer"}</span>
              {p.playUrl && <audio controls preload="none" src={p.playUrl} className="mt-2 w-full h-9" />}
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={!!busy} onClick={() => decide(p.id, "approve")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-60" data-testid="approve"><Check className="w-3.5 h-3.5" aria-hidden="true" />Approve as official</button>
                <button type="button" disabled={!!busy} onClick={() => decide(p.id, "decline")} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-60" data-testid="decline"><X className="w-3.5 h-3.5" aria-hidden="true" />Decline</button>
              </div>
            </div>
          ))}
        </>
      )}
      <Msg m={msg} />
    </section>
  );
}
