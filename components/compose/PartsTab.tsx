"use client";

// GRID Compose Room: the Parts tab. Every part plays together in sync (mute, solo, loop),
// with notes pinned to exact bars and beats. Parts are private to the people in the track.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Drum, Guitar, Layers, Loader2, Mic2, MessageSquare, Music2, Pause, Piano, Play, Plus, RefreshCw, Repeat, Sparkles, Trash2, Upload, Waves, X, Clock, Lock, Disc3, CheckCircle2, WifiOff, AlertTriangle } from "lucide-react";
import { validateAudio } from "@/components/grid/media";
import { signedUpload, type UploadHandle } from "@/lib/upload/signed-upload";
import { percent, progressLine } from "@/lib/upload/progress";
import LibraryOffers from "./LibraryOffers";
import { METERS, PART_TYPES, WANTABLE, audible, barLabel, detailsTag, mismatchText, partLabel, partShort, secondsPerBar, toBarBeat, toSeconds, type PartType } from "@/lib/compose/core";
import { WRITER_ROLES } from "@/lib/writers/core";

type Who = { id: string; name: string; username: string | null; avatar: string | null } | null;
type Part = { id: string; part: string; title: string; version: number; at: string; by: Who; url: string | null; bpm?: number | null; meter?: number | null; key?: string | null; genre?: string | null; role?: string | null };
type Note = { id: string; bar: number; beat: number; partId: string | null; body: string; at: string; author: Who };
type Hist = { id: string; part: string; title: string; version: number; at: string; by: string | null; removed: boolean; replaced: boolean };
type Track = { bpm: number | null; key: string | null; genre?: string | null; meter: number; partsWanted: string[]; parts: Part[]; history: Hist[]; notes: Note[] };

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const input = "rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-1.5 text-sm text-gray-900 dark:text-white";
const pill = "rounded-full text-xs font-bold px-3 py-1.5 whitespace-nowrap inline-flex items-center gap-1";
const STYLE: Record<string, { bg: string; fill: string; Icon: typeof Mic2 }> = {
  melody: { bg: "bg-emerald-500", fill: "fill-emerald-500", Icon: Mic2 }, chords: { bg: "bg-sky-500", fill: "fill-sky-500", Icon: Piano }, bass: { bg: "bg-amber-500", fill: "fill-amber-500", Icon: Guitar },
  drums: { bg: "bg-rose-500", fill: "fill-rose-500", Icon: Drum }, guitar: { bg: "bg-orange-500", fill: "fill-orange-500", Icon: Guitar }, accompaniment: { bg: "bg-fuchsia-500", fill: "fill-fuchsia-500", Icon: Waves },
  vocals: { bg: "bg-violet-500", fill: "fill-violet-500", Icon: Mic2 }, fx: { bg: "bg-teal-500", fill: "fill-teal-500", Icon: Sparkles }, full_mix: { bg: "bg-zinc-700", fill: "fill-zinc-700 dark:fill-zinc-300", Icon: Disc3 },
};
const style = (p: string) => STYLE[p] ?? { bg: "bg-gray-500", fill: "fill-gray-500", Icon: Music2 };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
const initial = (w: Who) => (w?.name ?? "?").trim().charAt(0).toUpperCase() || "?";

// Waveform peaks, worked out once per part in the browser.
const peaksCache = new Map<string, number[]>();
let sharedCtx: AudioContext | null = null;
function Wave({ id, url, color, fill, dim }: { id: string; url: string | null; color: string; fill: string; dim: boolean }) {
  const [peaks, setPeaks] = useState<number[] | null>(peaksCache.get(id) ?? null);
  useEffect(() => {
    if (peaks || !url) return;
    let live = true;
    (async () => {
      try {
        const res = await fetch(url);
        const len = Number(res.headers.get("content-length") || 0);
        if (!res.ok || len > 60 * 1024 * 1024) return;
        const buf = await res.arrayBuffer();
        sharedCtx ??= new AudioContext();
        const audio = await sharedCtx.decodeAudioData(buf);
        const ch = audio.getChannelData(0), n = 160, step = Math.max(1, Math.floor(ch.length / n));
        const out: number[] = [];
        for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step; j < Math.min(ch.length, (i + 1) * step); j += 16) m = Math.max(m, Math.abs(ch[j])); out.push(m); }
        const top = Math.max(0.01, ...out);
        const p = out.map((v) => Math.max(0.06, v / top));
        peaksCache.set(id, p);
        if (live) setPeaks(p);
      } catch { /* can't read this file in the browser: show a plain bar */ }
    })();
    return () => { live = false; };
  }, [id, url, peaks]);
  if (!peaks) return <span className={`block h-full rounded ${color} ${dim ? "opacity-15" : "opacity-30"}`} />;
  // One stretchy drawing, so it fits any lane width (even on a phone).
  return (
    <svg viewBox={`0 0 ${peaks.length} 100`} preserveAspectRatio="none" className={`block w-full h-full ${fill} ${dim ? "opacity-30" : ""}`} aria-hidden="true" data-testid="wave">
      {peaks.map((v, i) => <rect key={i} x={i + 0.15} width={0.7} y={50 - v * 50} height={v * 100} />)}
    </svg>
  );
}

export default function PartsTab({ songId, meId, isOwner, onChanged }: { songId: string; meId: string; isOwner: boolean; onChanged: () => void }) {
  const [t, setT] = useState<Track | null>(null);
  const [missing, setMissing] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [adding, setAdding] = useState<{ replace?: Part } | null>(null);
  const flash = (ok: boolean, text: string) => { setMsg({ ok, text }); setTimeout(() => setMsg(null), 5000); };

  const load = useCallback(async () => {
    const r = await fetch(`/api/compose/${songId}`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return setMissing(true);
    setT(await r.json());
  }, [songId]);
  useEffect(() => { const x = setTimeout(() => void load(), 0); return () => clearTimeout(x); }, [load]);

  // ── Player ──────────────────────────────────────────────────────────
  const audios = useRef(new Map<string, HTMLAudioElement>());
  const [dur, setDur] = useState<Record<string, number>>({});
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [muted, setMuted] = useState<Set<string>>(new Set());
  const [solo, setSolo] = useState<Set<string>>(new Set());
  const [loop, setLoop] = useState<{ on: boolean; from: number; to: number }>({ on: false, from: 1, to: 8 });
  const startAt = useRef(0);
  const raf = useRef(0);
  const tickRef = useRef<() => void>(() => undefined);
  const posRef = useRef(0);
  const bpm = t?.bpm || 120, meter = t?.meter || 4;
  const ids = useMemo(() => (t?.parts ?? []).map((p) => p.id), [t]);
  const total = Math.max(secondsPerBar(bpm, meter) * 8, ...Object.values(dur));
  const totalBars = Math.max(1, Math.ceil(total / secondsPerBar(bpm, meter)));
  const hear = useMemo(() => audible(ids, muted, solo), [ids, muted, solo]);

  useEffect(() => { audios.current.forEach((a, id) => { a.muted = !hear.has(id); }); }, [hear]);

  const seekAll = useCallback((s: number) => {
    audios.current.forEach((a) => { const d = a.duration || 0; try { a.currentTime = Math.min(s, d ? Math.max(0, d - 0.01) : s); } catch { /* not loaded yet */ } });
  }, []);
  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    audios.current.forEach((a) => a.pause());
    setPlaying(false);
  }, []);
  const tick = useCallback(() => {
    const now = performance.now() / 1000 - startAt.current;
    let p = now;
    if (loop.on) {
      const a = toSeconds(loop.from, 1, bpm, meter), b = toSeconds(loop.to + 1, 1, bpm, meter);
      if (p >= b) { p = a; startAt.current = performance.now() / 1000 - a; seekAll(a); audios.current.forEach((x) => { if (x.paused && a < (x.duration || 0)) void x.play().catch(() => undefined); }); }
    }
    if (p >= total) { stop(); posRef.current = 0; setPos(0); seekAll(0); return; }
    // Keep every part in time with the clock.
    audios.current.forEach((a) => {
      if (!a.duration || p >= a.duration) return;
      if (a.paused) void a.play().catch(() => undefined);
      if (Math.abs(a.currentTime - p) > 0.12) { try { a.currentTime = p; } catch { /* loading */ } }
    });
    posRef.current = p;
    setPos(p);
    raf.current = requestAnimationFrame(() => tickRef.current());
  }, [bpm, meter, loop, total, seekAll, stop]);
  // The running loop always calls the latest version (fresh loop settings and length).
  useEffect(() => { tickRef.current = tick; }, [tick]);
  function play() {
    if (!ids.length) return;
    const from = loop.on && (posRef.current < toSeconds(loop.from, 1, bpm, meter) || posRef.current >= toSeconds(loop.to + 1, 1, bpm, meter)) ? toSeconds(loop.from, 1, bpm, meter) : posRef.current;
    seekAll(from);
    startAt.current = performance.now() / 1000 - from;
    audios.current.forEach((a) => { if (from < (a.duration || Infinity)) void a.play().catch(() => undefined); });
    setPlaying(true);
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => tickRef.current());
  }
  function seek(s: number, andPlay = false) {
    const x = Math.max(0, Math.min(s, total - 0.05));
    posRef.current = x; setPos(x); seekAll(x);
    startAt.current = performance.now() / 1000 - x;
    if (andPlay && !playing) play();
  }
  useEffect(() => () => { cancelAnimationFrame(raf.current); audios.current.forEach((a) => a.pause()); }, []);

  const here = toBarBeat(pos, bpm, meter);
  const toggle = (set: Set<string>, id: string) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); return n; };

  // ── Actions ─────────────────────────────────────────────────────────
  async function remove(p: Part) {
    if (!confirm(`Remove ${partLabel(p.part).toLowerCase()} "${p.title}" from the track? It stays in the history.`)) return;
    const r = await fetch(`/api/compose/${songId}/parts/${p.id}`, { method: "DELETE" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) { flash(true, "Part removed."); void load(); onChanged(); } else flash(false, j.error || "Couldn't remove it.");
  }
  async function setWanted(next: string[]) {
    setT((x) => (x ? { ...x, partsWanted: next } : x));
    const r = await fetch(`/api/compose/${songId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partsWanted: next }) }).catch(() => null);
    if (!r?.ok) { flash(false, "Couldn't save. Try again."); void load(); }
  }

  if (missing) return <section className={`${card} p-6 text-sm text-gray-600`} role="status">The Compose Room is being set up. Check back soon.</section>;
  if (!t) return <section className={`${card} h-64 animate-pulse`} />;

  const notesByPart = (id: string) => t.notes.filter((n) => n.partId === id).length;
  const markerAt = (s: number) => `${Math.min(100, (s / total) * 100)}%`;
  const rulerStep = totalBars <= 16 ? 4 : totalBars <= 64 ? 8 : 16;

  return (
    <div className="space-y-4">
      <section className={`${card} p-4`} data-testid="parts">
        {/* Transport */}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => (playing ? stop() : play())} disabled={!ids.length} aria-label={playing ? "Pause all parts" : "Play all parts"} data-testid="play-all"
            className="w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white grid place-items-center disabled:opacity-40">{playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}</button>
          <span className="text-sm min-w-[8.5rem]" aria-live="off"><b className="text-gray-900 dark:text-white" data-testid="position">{barLabel(here.bar, here.beat)}</b><span className="block text-xs text-gray-500">{clock(pos)} of {clock(total)} · {t.bpm ?? "?"} BPM · {meter}/4{t.key ? ` · ${t.key}` : ""}</span></span>
          <span className="inline-flex items-center gap-1 text-xs">
            <button type="button" onClick={() => setLoop((l) => ({ ...l, on: !l.on }))} aria-pressed={loop.on} data-testid="loop" className={`${pill} border ${loop.on ? "bg-emerald-600 border-emerald-600 text-white" : "border-emerald-600 text-emerald-700 dark:text-emerald-400"}`}><Repeat className="w-3.5 h-3.5" />Loop bars</button>
            <input aria-label="Loop from bar" type="number" min={1} max={totalBars} value={loop.from} onChange={(e) => { const v = Math.max(1, Math.min(totalBars, Number(e.target.value) || 1)); setLoop((l) => ({ ...l, from: v, to: Math.max(v, l.to) })); }} className={`${input} w-14 !py-1`} />
            <span className="text-gray-500">to</span>
            <input aria-label="Loop to bar" type="number" min={1} max={totalBars} value={loop.to} onChange={(e) => { const v = Math.max(1, Math.min(totalBars, Number(e.target.value) || 1)); setLoop((l) => ({ ...l, to: Math.max(l.from, v) })); }} className={`${input} w-14 !py-1`} />
          </span>
          <button type="button" onClick={() => setAdding({})} data-testid="add-part" className={`${pill} bg-emerald-600 hover:bg-emerald-700 text-white sm:ml-auto`}><Plus className="w-3.5 h-3.5" />Add a part</button>
        </div>

        {msg && <p role="status" className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}

        {t.parts.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 p-6 text-center" data-testid="parts-empty">
            <Layers className="w-8 h-8 mx-auto text-emerald-600" aria-hidden="true" />
            <p className="mt-2 font-semibold text-gray-900 dark:text-white">No parts yet</p>
            <p className="text-sm text-gray-500">Add the first part: a melody, chords or a beat. Everyone in the track hears every part together, in time.</p>
            <button type="button" onClick={() => setAdding({})} className="mt-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">Add a part</button>
          </div>
        ) : (
          <div className="mt-4">
            {/* Ruler with bar numbers and note markers */}
            <div className="flex items-end gap-2">
              <span className="w-28 sm:w-44 shrink-0" />
              <span className="hidden sm:block w-[3.25rem] shrink-0" />
              <div className="relative flex-1 h-6 cursor-pointer" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * total); }} aria-hidden="true">
                {Array.from({ length: Math.ceil(totalBars / rulerStep) }, (_, i) => i * rulerStep + 1).map((b) => <span key={b} className="absolute bottom-0 text-[10px] text-gray-400 border-l border-gray-200 dark:border-zinc-700 pl-0.5" style={{ left: markerAt(toSeconds(b, 1, bpm, meter)) }}>{b}</span>)}
                {t.notes.map((n) => <span key={n.id} title={`${barLabel(n.bar, n.beat)}: ${n.body}`} className="absolute top-0 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-emerald-600 text-white text-[8px] font-bold grid place-items-center" style={{ left: markerAt(toSeconds(n.bar, n.beat, bpm, meter)) }}>{initial(n.author)}</span>)}
              </div>
            </div>
            <ul className="space-y-2 mt-1">
              {t.parts.map((p) => {
                const s = style(p.part), on = hear.has(p.id), d = dur[p.id] ?? 0;
                return (
                  <li key={p.id} className="flex items-center gap-2" data-testid="part-row">
                    <div className="w-28 sm:w-44 shrink-0 flex items-center gap-2 min-w-0">
                      <span className={`w-8 h-8 rounded-lg ${s.bg} grid place-items-center shrink-0`}><s.Icon className="w-4 h-4 text-white" aria-hidden="true" /></span>
                      <span className="min-w-0 text-xs">
                        <b className="block text-gray-900 dark:text-white truncate" title={p.title}>{partShort(p.part)}</b>
                        <span className="block text-gray-500 truncate">{p.by?.id === meId ? "You" : p.by?.name ?? "A composer"} · v{p.version}{notesByPart(p.id) ? ` · ${notesByPart(p.id)} note${notesByPart(p.id) === 1 ? "" : "s"}` : ""}</span>
                        {detailsTag(p) && (mismatchText(p as { bpm: number | null; meter: number | null; key: string | null }, { bpm: t.bpm, meter, key: t.key })
                          ? <span className="mt-0.5 inline-flex items-center gap-1 max-w-full rounded-full bg-amber-100 dark:bg-amber-950/40 px-1.5 text-[10px] font-semibold text-amber-900 dark:text-amber-300 truncate" title={mismatchText(p as { bpm: number | null; meter: number | null; key: string | null }, { bpm: t.bpm, meter, key: t.key }) ?? ""} data-testid="part-tag-warn"><AlertTriangle className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />{p.bpm && t.bpm && p.bpm !== t.bpm ? `${p.bpm} BPM: track is ${t.bpm}` : detailsTag(p)}</span>
                          : <span className="mt-0.5 inline-block max-w-full rounded-full bg-gray-100 dark:bg-zinc-800 px-1.5 text-[10px] text-gray-600 dark:text-gray-400 truncate" data-testid="part-tag">{detailsTag(p)}</span>)}
                      </span>
                    </div>
                    <span className="flex flex-col sm:flex-row gap-1 shrink-0">
                      <button type="button" aria-pressed={muted.has(p.id)} aria-label={`Mute ${partLabel(p.part)}`} onClick={() => setMuted((m) => toggle(m, p.id))} data-testid="mute" className={`w-6 h-6 rounded text-[10px] font-bold border ${muted.has(p.id) ? "bg-amber-400 border-amber-400 text-zinc-900" : "border-gray-300 dark:border-zinc-600 text-gray-500"}`}>M</button>
                      <button type="button" aria-pressed={solo.has(p.id)} aria-label={`Solo ${partLabel(p.part)}`} onClick={() => setSolo((m) => toggle(m, p.id))} data-testid="solo" className={`w-6 h-6 rounded text-[10px] font-bold border ${solo.has(p.id) ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300 dark:border-zinc-600 text-gray-500"}`}>S</button>
                    </span>
                    <div className="relative flex-1 h-11 rounded-md bg-gray-50 dark:bg-zinc-800 overflow-hidden cursor-pointer" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * total); }} title={`${p.title} · tap to jump here`}>
                      <span className="absolute inset-y-1 left-1 block" style={{ width: `calc(${d ? Math.min(100, (d / total) * 100) : 100}% - 0.5rem)` }}><Wave id={p.id} url={p.url} color={s.bg} fill={s.fill} dim={!on} /></span>
                      <span className="absolute inset-y-0 w-0.5 bg-red-500 pointer-events-none" style={{ left: markerAt(pos) }} aria-hidden="true" />
                    </div>
                    <span className="hidden md:flex gap-1 shrink-0">
                      <button type="button" onClick={() => setAdding({ replace: p })} aria-label={`Replace ${partLabel(p.part)} with a new version`} title="New version" data-testid="replace" className="w-7 h-7 rounded-full border border-gray-200 dark:border-zinc-700 grid place-items-center text-gray-500 hover:text-emerald-700 hover:border-emerald-500"><RefreshCw className="w-3.5 h-3.5" /></button>
                      {(p.by?.id === meId || isOwner) && <button type="button" onClick={() => remove(p)} aria-label={`Remove ${partLabel(p.part)}`} title="Remove" data-testid="remove" className="w-7 h-7 rounded-full border border-gray-200 dark:border-zinc-700 grid place-items-center text-gray-500 hover:text-red-600 hover:border-red-400"><Trash2 className="w-3.5 h-3.5" /></button>}
                    </span>
                    {p.url && <audio ref={(el) => { if (el) { audios.current.set(p.id, el); el.muted = !on; } else audios.current.delete(p.id); }} src={p.url} preload="auto" onLoadedMetadata={(e) => { const v = e.currentTarget.duration; if (Number.isFinite(v)) setDur((x) => ({ ...x, [p.id]: v })); }} className="hidden" />}
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11px] text-gray-500 md:hidden">Tip: to replace or remove a part, use a wider screen.</p>
          </div>
        )}

        {/* Parts this track still needs */}
        <div className="mt-4 rounded-xl border border-dashed border-amber-400 bg-amber-50/60 dark:bg-amber-900/10 p-3" data-testid="wanted">
          <p className="text-sm font-bold text-gray-900 dark:text-white">Parts this track still needs</p>
          <p className="text-xs text-gray-600 dark:text-gray-400">Tick what&apos;s missing so co-composers know where to help.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WANTABLE.map((w) => {
              const on = t.partsWanted.includes(w);
              return <button key={w} type="button" aria-pressed={on} onClick={() => setWanted(on ? t.partsWanted.filter((x) => x !== w) : [...t.partsWanted, w])} className={`rounded-full px-2.5 py-1 text-xs font-semibold border ${on ? "bg-amber-400 border-amber-400 text-zinc-900" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{on ? "Wanted: " : ""}{partShort(w)}</button>;
            })}
          </div>
        </div>
      </section>

      <LibraryOffers songId={songId} meId={meId} parts={t.parts} />

      <BarNotes t={t} songId={songId} here={here} meter={meter} onJump={(bar, beat) => seek(toSeconds(bar, beat, bpm, meter), true)} onSaved={load} />

      <section className={`${card} p-4`} data-testid="part-history">
        <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Clock className="w-4 h-4 text-emerald-600" aria-hidden="true" />Part history</h2>
        {t.history.length === 0 ? <p className="mt-2 text-sm text-gray-500">Nothing yet.</p> : (
          <ul className="mt-2 space-y-1.5">{t.history.slice(0, 10).map((h) => <li key={h.id} className="text-sm flex justify-between gap-3"><span className="text-gray-800 dark:text-gray-200">{h.by ?? "A composer"} {h.removed ? "removed" : h.replaced ? "replaced" : "added"} {partShort(h.part).toLowerCase()} <span className="text-gray-500">(v{h.version})</span></span><span className="text-xs text-gray-500 shrink-0">{ago(h.at)}</span></li>)}</ul>
        )}
        <p className="mt-3 text-xs text-gray-500 flex items-center gap-1"><Lock className="w-3.5 h-3.5" aria-hidden="true" />Parts are private to the people in this track. Earlier versions are kept.</p>
      </section>

      {adding && <AddPart songId={songId} track={t} replace={adding.replace} onClose={() => setAdding(null)} onSaved={(text) => { setAdding(null); flash(true, text); void load(); onChanged(); }} />}
    </div>
  );
}

function BarNotes({ t, songId, here, meter, onJump, onSaved }: { t: Track; songId: string; here: { bar: number; beat: number }; meter: number; onJump: (bar: number, beat: number) => void; onSaved: () => void }) {
  const [bar, setBar] = useState(here.bar);
  const [beat, setBeat] = useState(here.beat);
  const [partId, setPartId] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch(`/api/compose/${songId}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bar, beat, body, partId: partId || null }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok) { setBody(""); onSaved(); } else setErr(j.error || "Couldn't save the note.");
  }
  const partName = (id: string | null) => { const p = t.parts.find((x) => x.id === id); return p ? partShort(p.part) : null; };
  return (
    <section className={`${card} p-4`} data-testid="bar-notes">
      <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><MessageSquare className="w-4 h-4 text-emerald-600" aria-hidden="true" />Notes on the track</h2>
      <p className="text-xs text-gray-500">Pin a note to an exact bar and beat. Tap a note to hear that spot.</p>
      {t.notes.length === 0 ? <p className="mt-3 text-sm text-gray-500">No notes yet.</p> : (
        <ul className="mt-2 space-y-3">{t.notes.map((n) => (
          <li key={n.id} className="text-sm" data-testid="bar-note">
            <button type="button" onClick={() => onJump(n.bar, n.beat)} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold px-2 py-0.5 hover:bg-emerald-100"><Play className="w-2.5 h-2.5" aria-hidden="true" />{barLabel(n.bar, n.beat)}</button>
            <span className="text-[11px] text-gray-500 ml-1">{n.author?.name ?? "A composer"}{partName(n.partId) ? ` on ${partName(n.partId)}` : ""} · {ago(n.at)}</span>
            <p className="mt-0.5 text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words">{n.body}</p>
          </li>))}</ul>
      )}
      <form onSubmit={save} className="mt-4 rounded-xl border border-gray-200 dark:border-zinc-700 p-3 space-y-2">
        <div className="flex flex-wrap items-end gap-2 text-xs">
          <label className="font-semibold text-gray-700 dark:text-gray-300">Bar<input type="number" min={1} max={9999} value={bar} onChange={(e) => setBar(Math.max(1, Number(e.target.value) || 1))} className={`${input} block w-20 mt-0.5`} data-testid="note-bar" /></label>
          <label className="font-semibold text-gray-700 dark:text-gray-300">Beat<input type="number" min={1} max={meter} value={beat} onChange={(e) => setBeat(Math.max(1, Math.min(meter, Number(e.target.value) || 1)))} className={`${input} block w-16 mt-0.5`} data-testid="note-beat" /></label>
          <label className="font-semibold text-gray-700 dark:text-gray-300">On<select value={partId} onChange={(e) => setPartId(e.target.value)} className={`${input} block mt-0.5`}><option value="">The whole track</option>{t.parts.map((p) => <option key={p.id} value={p.id}>{partShort(p.part)}: {p.title}</option>)}</select></label>
          <button type="button" onClick={() => { setBar(here.bar); setBeat(here.beat); }} className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline pb-1.5">Use where the player is ({barLabel(here.bar, here.beat)})</button>
        </div>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={2} required placeholder="e.g. Try a minor 7th here?" aria-label="Note" className={`${input} w-full`} data-testid="note-body" />
        {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
        <button type="submit" disabled={busy || !body.trim()} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-1.5 disabled:opacity-50" data-testid="note-save">{busy ? "Saving…" : `Add note at ${barLabel(bar, beat)}`}</button>
      </form>
    </section>
  );
}

function AddPart({ songId, track, replace, onClose, onSaved }: { songId: string; track: Track | null; replace?: Part; onClose: () => void; onSaved: (text: string) => void }) {
  const [part, setPart] = useState<PartType>((replace?.part as PartType) ?? "melody");
  const [title, setTitle] = useState(replace?.title ?? "");
  // Same sections as "Start a track", pre-filled from the track (or from the part being replaced).
  const trackMeter = track?.meter || 4;
  const [bpm, setBpm] = useState(String(replace?.bpm ?? track?.bpm ?? ""));
  const [meterSel, setMeterSel] = useState<number>(replace?.meter ?? trackMeter);
  const [keySel, setKeySel] = useState(replace?.key ?? track?.key ?? "");
  const [genre, setGenre] = useState(replace?.genre ?? track?.genre ?? "");
  const [role, setRole] = useState(replace?.role ?? "composer");
  const startWanted = track?.partsWanted ?? [];
  const [wanted, setWanted] = useState<string[]>(startWanted);
  const wantedFor = (w: string[], pt: string) => w.filter((x) => x !== pt);
  const warn = mismatchText({ bpm: Number(bpm) || null, meter: meterSel, key: keySel.trim() || null }, { bpm: track?.bpm ?? null, meter: trackMeter, key: track?.key ?? null });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // Upload progress: "uploading" (with bytes), "saving" (adding to the track), "stalled" (connection stopped).
  const [phase, setPhase] = useState<"idle" | "uploading" | "saving" | "stalled">("idle");
  const [prog, setProg] = useState({ loaded: 0, total: 0, startedAt: 0, now: 0 });
  const handle = useRef<UploadHandle | null>(null);
  const uploaded = useRef<{ path: string; fileKey: string } | null>(null);
  const fileKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;
  useEffect(() => () => handle.current?.cancel(), []);

  async function saveToTrack(path: string, f: File) {
    setPhase("saving");
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 30_000);
    const save = await fetch(`/api/compose/${songId}/parts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ part, title: title.trim() || f.name.replace(/\.[^.]+$/, ""), path, replacesId: replace?.id ?? null, bpm: bpm || null, meter: meterSel, key: keySel.trim() || null, genre: genre.trim() || null, role }), signal: ctl.signal }).catch(() => null);
    clearTimeout(t);
    const j = save ? await save.json().catch(() => ({})) : {};
    setBusy(false);
    setPhase("idle");
    // "Parts you need": the part just added isn't needed any more; save any other changes too.
    const nextWanted = wantedFor(wanted, part);
    if (save?.ok && (nextWanted.length !== startWanted.length || nextWanted.some((w) => !startWanted.includes(w)))) await fetch(`/api/compose/${songId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partsWanted: nextWanted }) }).catch(() => null);
    if (save?.ok) onSaved(replace ? `New version saved (v${j.version}).` : `${partLabel(part)} added. Everyone in the track can hear it now.`);
    else setErr(save ? j.error || "Couldn't save the part." : "Your file is uploaded, but adding it to the track took too long. Press the button again: it won't upload twice.");
  }

  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setErr("Choose an audio file.");
    const bad = validateAudio(file);
    if (bad) return setErr(bad);
    setBusy(true); setErr("");
    // Already uploaded (only adding it to the track failed): don't upload again.
    if (uploaded.current?.fileKey === fileKey(file)) return saveToTrack(uploaded.current.path, file);
    const res = await fetch(`/api/writers/${songId}/demo-url`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentType: file.type, size: file.size }) }).catch(() => null);
    const tk = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) { setBusy(false); return setErr(tk.error || "Couldn't start the upload. Check your connection and try again."); }
    const started = Date.now();
    setProg({ loaded: 0, total: file.size, startedAt: started, now: started });
    setPhase("uploading");
    handle.current = await signedUpload(tk.bucket, tk.path, tk.token, file, (loaded, total) => setProg({ loaded, total, startedAt: started, now: Date.now() }));
    const r = await handle.current.done;
    handle.current = null;
    if (!r.ok) {
      setBusy(false);
      if (r.reason === "cancelled") { setPhase("idle"); return; }
      if (r.reason === "stalled" || r.reason === "network") { setPhase("stalled"); return; }
      setPhase("idle");
      return setErr(r.message && /size|large|exceed/i.test(r.message) ? "This file is too big for GRID's storage. Export an MP3 or a shorter file." : "The upload failed. Try again.");
    }
    uploaded.current = { path: tk.path, fileKey: fileKey(file) };
    await saveToTrack(tk.path, file);
  }
  function cancel() {
    handle.current?.cancel();
  }
  const pct = percent(prog.loaded, prog.total);
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="add-part-title">
      <form onSubmit={go} className="w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 p-5 space-y-3" data-testid="add-part-form">
        <div className="flex items-center justify-between"><h2 id="add-part-title" className="text-lg font-bold text-gray-900 dark:text-white">{replace ? `New version of ${partShort(replace.part).toLowerCase()}` : "Add a part"}</h2><button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button></div>
        {!replace && <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">What is it?<select value={part} onChange={(e) => setPart(e.target.value as PartType)} className={`${input} mt-1 w-full`} data-testid="part-type">{PART_TYPES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>}
        <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Name<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Rhodes, Am7 – Fmaj7 – C – G6" className={`${input} mt-1 w-full`} data-testid="part-title" /></label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Tempo (BPM)<input inputMode="numeric" maxLength={3} value={bpm} onChange={(e) => setBpm(e.target.value.replace(/\D/g, ""))} placeholder="120" className={`${input} mt-1 w-full ${warn && Number(bpm) && track?.bpm && Number(bpm) !== track.bpm ? "border-amber-400" : ""}`} data-testid="part-bpm" /></label>
          <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Beats per bar<select value={meterSel} onChange={(e) => setMeterSel(Number(e.target.value))} className={`${input} mt-1 w-full`} data-testid="part-meter">{METERS.map((m) => <option key={m} value={m}>{m}/4</option>)}</select></label>
          <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Key<input maxLength={12} value={keySel} onChange={(e) => setKeySel(e.target.value)} placeholder="A minor" className={`${input} mt-1 w-full`} data-testid="part-key" /></label>
          <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Genre<input maxLength={40} value={genre} onChange={(e) => setGenre(e.target.value)} placeholder="House" className={`${input} mt-1 w-full`} data-testid="part-genre" /></label>
        </div>
        {warn ? (
          <p className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-2.5 text-xs text-amber-900 dark:text-amber-300 flex gap-1.5" data-testid="part-mismatch"><AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />{warn}</p>
        ) : track?.bpm || track?.key ? (
          <p className="text-xs text-emerald-700 dark:text-emerald-400" data-testid="part-match">✓ Matches the track ({[track?.bpm ? `${track.bpm} BPM` : null, `${trackMeter}/4`, track?.key || null].filter(Boolean).join(" · ")})</p>
        ) : null}
        <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Your role<select value={role} onChange={(e) => setRole(e.target.value)} className={`${input} mt-1 w-full`} data-testid="part-role">{WRITER_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <div className="text-sm font-semibold text-gray-800 dark:text-gray-200">Parts you need (optional)
          <div className="mt-1 flex flex-wrap gap-1.5" data-testid="part-wanted">{WANTABLE.map((w) => { const on = wantedFor(wanted, part).includes(w); const adding = w === part; return <button key={w} type="button" aria-pressed={on} disabled={adding} title={adding ? "You're adding this part now" : undefined} onClick={() => setWanted(on ? wanted.filter((x) => x !== w) : [...wanted, w])} className={`rounded-full px-2.5 py-1 text-xs font-semibold border ${adding ? "border-emerald-500 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20" : on ? "bg-amber-400 border-amber-400 text-zinc-900" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{adding ? "✓ " : ""}{partShort(w)}</button>; })}</div>
        </div>
        <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Audio file<input type="file" accept="audio/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm" data-testid="part-file" /></label>
        <p className="text-xs text-gray-500">Export from bar 1 at the track&apos;s tempo so it lines up with the other parts. MP3, WAV, M4A, AAC, OGG or FLAC, up to 49.9 MB. {part === "full_mix" ? "A full mix can be sold from the License tab." : ""}</p>
        {phase === "uploading" && (
          <div className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-3" role="status" data-testid="part-progress">
            <div className="flex justify-between gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300"><span>Uploading… {pct}%</span><span className="text-right">{progressLine(prog.loaded, prog.total, prog.now - prog.startedAt)}</span></div>
            <div className="mt-2 h-2 rounded-full bg-gray-200 dark:bg-zinc-700 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress"><div className="h-full bg-emerald-600 rounded-full transition-[width] duration-300" style={{ width: `${pct}%` }} /></div>
            <p className="mt-2 text-[11px] text-gray-500">Keep this tab open.{file && /wav|flac/i.test(file.type) ? " Tip: an MP3 of the same part uploads about 10× faster than a WAV." : ""}</p>
          </div>
        )}
        {phase === "saving" && (
          <div className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-3" role="status" data-testid="part-saving">
            <div className="flex justify-between text-xs font-semibold text-gray-700 dark:text-gray-300"><span className="flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />Uploaded</span><span>Adding to the track…</span></div>
            <div className="mt-2 h-2 rounded-full bg-gray-200 dark:bg-zinc-700 overflow-hidden"><div className="h-full w-full bg-emerald-600 rounded-full" /></div>
          </div>
        )}
        {phase === "stalled" && (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3" role="alert" data-testid="part-stalled">
            <p className="text-sm font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5"><WifiOff className="w-4 h-4" aria-hidden="true" />Upload paused at {pct}%</p>
            <p className="text-xs text-amber-900 dark:text-amber-300 mt-1">Your connection stopped for 20 seconds. Nothing was lost: try again, or pick a smaller MP3.</p>
          </div>
        )}
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        {phase === "uploading" ? (
          <div className="flex gap-2">
            <button type="button" onClick={cancel} className="flex-1 rounded-full border border-gray-300 dark:border-zinc-700 font-bold py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:border-gray-400" data-testid="part-cancel">Cancel</button>
            <button type="submit" disabled className="flex-[2] rounded-full bg-emerald-600 text-white font-bold py-2.5 opacity-60 inline-flex items-center justify-center gap-1" data-testid="part-save"><Loader2 className="w-4 h-4 animate-spin" />Uploading {pct}%</button>
          </div>
        ) : (
          <button type="submit" disabled={busy} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-60 inline-flex items-center justify-center gap-1" data-testid="part-save">{phase === "saving" ? <><Loader2 className="w-4 h-4 animate-spin" />Saving…</> : phase === "stalled" ? <><RefreshCw className="w-4 h-4" />Try again</> : <><Upload className="w-4 h-4" />{replace ? (warn ? "Save new version anyway" : "Save new version") : warn ? "Add part anyway" : "Add part"}</>}</button>
        )}
      </form>
    </div>
  );
}
