"use client";

// GRID Compose Room: "Parts wanted". Producers post the part they need with a fee paid up front and
// held by GRID; composers send a take; the producer picks one, which pays the composer and adds them
// to the track's split sheet. Requests can be cancelled for a full refund before a take is picked.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Crown, HandCoins, Layers, Music2, Pause, Play, Plus, ShieldCheck, Upload, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { validateAudio } from "@/components/grid/media";
import { WANTABLE, partLabel, partShort } from "@/lib/compose/core";
import { SPLIT_OPTIONS, gbp, pctLabel } from "@/lib/compose/library-core";

type Person = { id: string; name: string; username: string | null; avatar: string | null } | null;
type Req = { id: string; title: string; details: string | null; part: string; feePence: number; splitPct: number; status: string; createdAt: string; requester: Person; mine: boolean; takes: number; myTake: boolean; song: { id: string; title: string; genre: string | null; bpm: number | null; key: string | null } | null };
type Track = { id: string; title: string; genre: string | null; bpm: number | null };
type Take = { id: string; composer: Person; note: string | null; status: string; at: string; url: string | null };

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const label = "text-xs font-bold uppercase tracking-wider text-gray-500";
const field = "mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm font-normal text-gray-900 dark:text-white";
const GR = ["from-emerald-400 to-emerald-800", "from-fuchsia-400 to-purple-800", "from-orange-300 to-red-700", "from-sky-400 to-indigo-700"];
const grad = (id: string) => GR[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GR.length];
const ago = (iso: string) => { const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5); return d < 1 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };

export default function WantedClient({ notice }: { notice?: React.ReactNode }) {
  const [mine, setMine] = useState(false);
  const [d, setD] = useState<{ ready: boolean; cards: Req[]; tracks: Track[] } | null>(null);
  const [posting, setPosting] = useState(false);
  const [taking, setTaking] = useState<Req | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const load = useCallback(async (m: boolean) => {
    const r = await fetch(`/api/compose/wanted${m ? "?mine=1" : ""}`, { cache: "no-store" }).catch(() => null);
    setD(r?.ok ? await r.json() : { ready: false, cards: [], tracks: [] });
  }, []);
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("mine") === "1";
    const t = setTimeout(() => { setMine(m); void load(m); }, 0);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => () => { audio.current?.pause(); }, []);
  const switchTab = (m: boolean) => { setMine(m); setD(null); void load(m); };

  async function hear(id: string, url?: string | null) {
    setMsg(null);
    if (playing === id) { audio.current?.pause(); setPlaying(null); return; }
    audio.current?.pause();
    let src = url ?? null;
    if (!src) {
      const r = await fetch(`/api/compose/wanted/${id}/reference`).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok || !j.url) return setMsg({ ok: false, text: j.error || "Couldn't play the track." });
      src = j.url as string;
    }
    const a = new Audio(src);
    a.onended = () => setPlaying(null);
    audio.current = a; setPlaying(id);
    a.play().catch(() => setPlaying(null));
  }

  return (
    <>
      <main className="col-span-12 lg:col-span-6 space-y-4 min-w-0">
        {notice}
        <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="wanted-hero">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Compose Room · Parts wanted</p>
          <h1 className="text-2xl font-bold mt-1">Get paid to play on other people&apos;s tracks</h1>
          <p className="text-emerald-50/90 mt-2 text-sm">Producers post the part they need with a fee held by GRID. Send your take; if it&apos;s picked, you&apos;re paid and added to the split sheet.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => setPosting(true)} className="px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1" data-testid="post-request"><Plus className="w-4 h-4" aria-hidden="true" />Post a request</button>
            <Link href="/compose/library" className="px-5 py-2.5 rounded-full font-bold border-2 border-white/70 hover:bg-white/10 inline-flex items-center gap-1"><Layers className="w-4 h-4" aria-hidden="true" />Parts library</Link>
          </div>
        </section>

        <div className="flex gap-2" role="tablist">
          {[[false, "Open requests"], [true, "My requests"]].map(([m, l]) => <button key={String(m)} type="button" role="tab" aria-selected={mine === m} onClick={() => switchTab(m as boolean)} className={`rounded-full px-4 py-2 text-sm font-bold ${mine === m ? "bg-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-gray-700 dark:text-gray-200"}`} data-testid={m ? "tab-mine" : "tab-open"}>{l as string}</button>)}
        </div>
        {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}

        {!d ? <div className={`${card} h-40 animate-pulse`} /> : !d.ready ? (
          <p className={`${card} p-4 text-sm text-gray-600`} role="status">Parts wanted is being set up. Check back soon.</p>
        ) : d.cards.length === 0 ? (
          <div className={`${card} p-6 text-center`} data-testid="wanted-empty">
            <HandCoins className="w-8 h-8 mx-auto text-emerald-600" aria-hidden="true" />
            <p className="mt-2 font-semibold text-gray-900 dark:text-white">{mine ? "You haven't posted a request yet" : "No open requests right now"}</p>
            <p className="text-sm text-gray-500">Need a bass line, a guitar riff or strings? Post a request and composers will send takes.</p>
            <button type="button" onClick={() => setPosting(true)} className="mt-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">Post a request</button>
          </div>
        ) : d.cards.map((r) => (
          <article key={r.id} className={`${card} p-4`} data-testid="wanted-card">
            <div className="flex items-start gap-3">
              <span className={`w-11 h-11 rounded-lg bg-gradient-to-br ${grad(r.id)} grid place-items-center shrink-0`}><Music2 className="w-5 h-5 text-white" aria-hidden="true" /></span>
              <div className="flex-1 min-w-0">
                <b className="block text-gray-900 dark:text-white break-words">{r.title}</b>
                <p className="text-xs text-gray-500">{r.mine ? "Your request" : r.requester?.name ?? "A producer"}{r.song?.genre ? ` · ${r.song.genre}` : ""}{r.song?.bpm ? ` · ${r.song.bpm} BPM` : ""}{r.song?.key ? ` · ${r.song.key}` : ""} · {ago(r.createdAt)}</p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                  <span className="rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 px-2 py-0.5">{partShort(r.part)}</span>
                  <span className="rounded-full bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 px-2 py-0.5 inline-flex items-center gap-1"><ShieldCheck className="w-3 h-3" aria-hidden="true" />{gbp(r.feePence)} held by GRID</span>
                  <span className="rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 px-2 py-0.5">+ {pctLabel(r.splitPct)} split</span>
                  <span className="rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 px-2 py-0.5" data-testid="take-count">{r.takes} take{r.takes === 1 ? "" : "s"} sent</span>
                  {r.mine && r.status !== "open" && <span className="rounded-full bg-gray-900 text-white px-2 py-0.5">{r.status === "awarded" ? "Take picked" : r.status === "pending" ? "Waiting for payment" : r.status}</span>}
                </div>
                {r.details && <p className="mt-2 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{r.details}</p>}
              </div>
              <b className="text-xl text-gray-900 dark:text-white shrink-0">{gbp(r.feePence)}</b>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {!r.mine && <button type="button" onClick={() => setTaking(r)} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2" data-testid="send-take">{r.myTake ? "Send a new take" : "Send my take"}</button>}
              <button type="button" onClick={() => hear(r.id)} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2 inline-flex items-center gap-1" data-testid="hear-track">{playing === r.id ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}Hear the track</button>
              {r.myTake && <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" aria-hidden="true" />Take sent</span>}
            </div>
            {r.mine && r.status === "open" && <Takes r={r} playing={playing} onHear={hear} onDone={(text) => { setMsg({ ok: true, text }); void load(true); }} onError={(text) => setMsg({ ok: false, text })} />}
          </article>
        ))}
      </main>

      <aside className="col-span-12 lg:col-span-3 space-y-4">
        <section className={`${card} p-4`}>
          <p className={label}>How it works</p>
          <ol className="mt-2 space-y-2 text-sm text-gray-700 dark:text-gray-300">
            {["Post the part you need and the fee", "GRID holds the fee", "Composers send takes, you pick one", "They're paid and join your split sheet"].map((s, i) => <li key={s} className="flex gap-2"><span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold grid place-items-center shrink-0">{i + 1}</span>{s}</li>)}
          </ol>
          <p className="mt-3 text-xs text-gray-500">Changed your mind? Cancel before you pick a take and you get the whole fee back.</p>
        </section>
        <section className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-4">
          <p className="text-sm text-amber-900 dark:text-amber-200"><Crown className="w-4 h-4 inline" aria-hidden="true" /> Composers keep <b>80%</b> of the fee (<b>90%</b> with Premium). <Link href="/pro" className="font-bold underline">See Premium</Link></p>
        </section>
      </aside>

      {posting && d && <PostDialog tracks={d.tracks} onClose={() => setPosting(false)} />}
      {taking && <TakeDialog r={taking} onClose={() => setTaking(null)} onSent={() => { setTaking(null); setMsg({ ok: true, text: "Take sent. You'll get a notification if it's picked." }); void load(mine); }} />}
    </>
  );
}

function Takes({ r, playing, onHear, onDone, onError }: { r: Req; playing: string | null; onHear: (id: string, url?: string | null) => void; onDone: (t: string) => void; onError: (t: string) => void }) {
  const [takes, setTakes] = useState<Take[] | null>(null);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    let live = true;
    fetch(`/api/compose/wanted/${r.id}/takes`, { cache: "no-store" }).then((x) => (x.ok ? x.json() : { takes: [] })).then((j) => live && setTakes(j.takes ?? [])).catch(() => live && setTakes([]));
    return () => { live = false; };
  }, [r.id]);
  async function pick(t: Take) {
    if (!window.confirm(`Pick ${t.composer?.name ?? "this composer"}'s take? They'll be paid ${gbp(r.feePence)} (minus GRID's fee) and join your track at ${pctLabel(r.splitPct)}.`)) return;
    setBusy(t.id);
    const x = await fetch(`/api/compose/wanted/${r.id}/pick`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ takeId: t.id }) }).catch(() => null);
    const j = x ? await x.json().catch(() => ({})) : {};
    setBusy("");
    if (x?.ok) onDone(`Picked. ${t.composer?.name ?? "The composer"} has been paid and their take is in your track.`); else onError(j.error || "Couldn't pick that take.");
  }
  async function cancel() {
    if (!window.confirm("Cancel this request? You'll get the full fee back.")) return;
    setBusy("cancel");
    const x = await fetch(`/api/compose/wanted/${r.id}/cancel`, { method: "POST" }).catch(() => null);
    const j = x ? await x.json().catch(() => ({})) : {};
    setBusy("");
    if (x?.ok) onDone("Request cancelled. Your refund is on its way."); else onError(j.error || "Couldn't cancel.");
  }
  return (
    <div className="mt-3 border-t border-gray-100 dark:border-zinc-800 pt-3" data-testid="takes">
      <p className="text-sm font-bold text-gray-900 dark:text-white">Takes</p>
      {!takes ? <p className="text-sm text-gray-500">Loading…</p> : takes.length === 0 ? <p className="text-sm text-gray-500">No takes yet. Composers will be notified as they browse.</p> : (
        <ul className="mt-2 space-y-2">{takes.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-100 dark:border-zinc-800 p-2.5" data-testid="take-row">
            <button type="button" onClick={() => onHear(t.id, t.url)} disabled={!t.url} aria-label={`Play ${t.composer?.name ?? "take"}`} className="w-9 h-9 rounded-full bg-emerald-600 text-white grid place-items-center disabled:opacity-50">{playing === t.id ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}</button>
            <span className="flex-1 min-w-[8rem] text-sm"><b className="block text-gray-900 dark:text-white">{t.composer?.name ?? "A composer"}</b>{t.note && <span className="text-xs text-gray-500">{t.note}</span>}</span>
            <button type="button" onClick={() => pick(t)} disabled={!!busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 disabled:opacity-60" data-testid="pick-take">{busy === t.id ? "Picking…" : "Pick this take"}</button>
          </li>
        ))}</ul>
      )}
      <button type="button" onClick={cancel} disabled={!!busy} className="mt-3 text-xs font-bold text-gray-600 dark:text-gray-300 underline" data-testid="cancel-request">{busy === "cancel" ? "Cancelling…" : "Cancel and get a refund"}</button>
    </div>
  );
}

function PostDialog({ tracks, onClose }: { tracks: Track[]; onClose: () => void }) {
  const [songId, setSongId] = useState(tracks[0]?.id ?? "");
  const [part, setPart] = useState<string>("bass");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [fee, setFee] = useState("40");
  const [split, setSplit] = useState(5);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/compose/wanted", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ songId, part, title, details, fee, split }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && j.url) { window.location.href = j.url; return; }
    setBusy(false); setErr(j.error || "Couldn't post the request.");
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Post a request" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={go} className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 p-5 space-y-3" data-testid="post-form">
        <div className="flex items-start justify-between"><h2 className="text-lg font-bold text-gray-900 dark:text-white">Post a request</h2><button type="button" onClick={onClose} aria-label="Close"><X className="w-5 h-5 text-gray-400" /></button></div>
        {tracks.length === 0 ? <p className="rounded-lg bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-200">Start a track first, so composers can hear what they&apos;re playing on. <Link href="/compose" className="font-bold underline">Start a track</Link></p> : (
          <>
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">For which track<select value={songId} onChange={(e) => setSongId(e.target.value)} className={field} data-testid="post-track">{tracks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Part you need<select value={part} onChange={(e) => setPart(e.target.value)} className={field} data-testid="post-part">{WANTABLE.map((p) => <option key={p} value={p}>{partLabel(p)}</option>)}</select></label>
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Describe it<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required placeholder="e.g. Rolling bass line, 124 BPM, A minor" className={field} data-testid="post-title" /></label>
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Details (optional)<textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1500} rows={3} placeholder="Feel, references, bars, deadline…" className={field} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Fee (£)<input value={fee} onChange={(e) => setFee(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className={field} data-testid="post-fee" /></label>
              <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Split share you&apos;ll give<select value={split} onChange={(e) => setSplit(Number(e.target.value))} className={field}>{SPLIT_OPTIONS.map((s) => <option key={s} value={s}>{s}%</option>)}</select></label>
            </div>
            <ul className="space-y-1 text-xs text-gray-600 dark:text-gray-400">
              <li className="flex gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />You pay the fee now. GRID holds it until you pick a take.</li>
              <li className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />No take you like? Cancel for a full refund.</li>
            </ul>
            {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
            <button type="submit" disabled={busy || !songId} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-60" data-testid="post-pay">{busy ? "Opening secure checkout…" : `Pay ${gbp(Math.round(Number(fee) * 100) || 0)} and post`}</button>
          </>
        )}
      </form>
    </div>
  );
}

function TakeDialog({ r, onClose, onSent }: { r: Req; onClose: () => void; onSent: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setErr("Choose your audio file.");
    const bad = validateAudio(file);
    if (bad) return setErr(bad);
    setBusy(true); setErr("");
    const res = await fetch(`/api/compose/wanted/${r.id}/upload`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentType: file.type, size: file.size }) }).catch(() => null);
    const tk = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) { setBusy(false); return setErr(tk.error || "Couldn't start the upload."); }
    const { error } = await createClient().storage.from(tk.bucket).uploadToSignedUrl(tk.path, tk.token, file, { contentType: file.type });
    if (error) { setBusy(false); return setErr("The upload failed. Try again."); }
    const save = await fetch(`/api/compose/wanted/${r.id}/takes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: tk.path, note }) }).catch(() => null);
    const j = save ? await save.json().catch(() => ({})) : {};
    setBusy(false);
    if (save?.ok) onSent(); else setErr(j.error || "Couldn't send your take.");
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Send my take" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={go} className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-5 space-y-3" data-testid="take-form">
        <div className="flex items-start justify-between"><div><p className={label}>Send my take</p><h2 className="text-lg font-bold text-gray-900 dark:text-white">{r.title}</h2><p className="text-sm text-gray-500">{partLabel(r.part)} · {gbp(r.feePence)} + {pctLabel(r.splitPct)} split if picked</p></div><button type="button" onClick={onClose} aria-label="Close"><X className="w-5 h-5 text-gray-400" /></button></div>
        <label className="block rounded-xl border-2 border-dashed border-gray-300 dark:border-zinc-700 p-4 text-center cursor-pointer text-sm">
          <Upload className="w-6 h-6 mx-auto text-emerald-600" aria-hidden="true" />
          <span className="block mt-1 font-semibold text-gray-900 dark:text-white">{file ? file.name : "Choose your audio (MP3, WAV, up to 50 MB)"}</span>
          <input type="file" accept="audio/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="take-file" />
        </label>
        <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Note (optional)<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. Played on a P-bass, starts at bar 9" className={field} /></label>
        <p className="text-xs text-gray-500">Only the producer hears your take. If they pick it, it goes into their track and you join the split sheet.</p>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-60" data-testid="take-send">{busy ? "Sending…" : "Send take"}</button>
      </form>
    </div>
  );
}
