"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgePoundSterling, Check, Clapperboard, Clock, Crown, MessageCircle, Send, Star, X } from "lucide-react";
import { BRIEF_TERMS, budgetText, closesText, labelForUse } from "@/lib/writers/briefs";

type Brief = { id: string; title: string; company: string | null; description: string; useType: string; budgetMin: number | null; budgetMax: number | null; genres: string[]; deadline: string | null; status: string; poster: { id: string; name: string } | null };
type Pitch = { id: string; status: string; message: string | null; song: { title: string; genre: string | null; writers: string[] }; pitcher: { id: string; name: string } | null; audio: string | null; listingId: string | null };
type Song = { id: string; title: string; demos: { id: string; title: string }[]; listingId: string | null };
type Data = { isPoster: boolean; brief: Brief; pitches?: Pitch[]; canPitch?: boolean; songs?: Song[]; myPitches?: { id: string; songId: string; status: string; title: string }[] };

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const input = "rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-gray-900 dark:text-white";
const PITCH_STATUS: Record<string, string> = { sent: "Sent", shortlisted: "Shortlisted ★", declined: "Not this time" };

export default function BriefView({ bid }: { bid: string }) {
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  const [songId, setSongId] = useState("");
  const [demoId, setDemoId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/writers/briefs/${bid}`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return setMissing(true);
    const j: Data = await r.json();
    setD(j);
    const first = (j.songs ?? []).find((s) => !(j.myPitches ?? []).some((p) => p.songId === s.id) && s.demos.length);
    if (first) { setSongId((cur) => cur || first.id); setDemoId((cur) => cur || first.demos[0].id); }
  }, [bid]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  if (missing) return <div className={`${card} p-8 text-center`}><p className="font-bold text-gray-900 dark:text-white">Brief not found</p><Link href="/writers/briefs" className="mt-2 inline-block text-sm font-bold text-emerald-700">All briefs</Link></div>;
  if (!d) return <div className={`${card} h-48 animate-pulse`} />;
  const b = d.brief;
  const closes = closesText(b.deadline);
  const open = b.status === "open" && closes !== "Closed";

  async function pitch() {
    setBusy("pitch"); setMsg(null);
    const r = await fetch(`/api/writers/briefs/${bid}/pitch`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ songId, demoId, message }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (r?.ok) { setMsg({ ok: true, text: "Pitched! The poster has been notified." }); setMessage(""); setSongId(""); setDemoId(""); void load(); }
    else setMsg({ ok: false, text: j.error || "Couldn't send the pitch." });
  }
  async function respond(pid: string, status: "shortlisted" | "declined") {
    setBusy(pid);
    await fetch(`/api/writers/briefs/${bid}/pitches/${pid}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }).catch(() => null);
    setBusy(""); void load();
  }
  async function chat(userId: string, title: string) {
    setBusy(`chat:${userId}`);
    const r = await fetch("/api/messages/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ otherUserId: userId }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (r?.ok && j.conversationId) router.push(`/messages/${j.conversationId}?draft=${encodeURIComponent(`Hi, thanks for pitching “${title}” for “${b.title}”. I'd like to talk about it.`)}`);
    else setMsg({ ok: false, text: j.error || "Couldn't start the chat." });
  }
  async function setStatus(status: "open" | "closed") {
    setBusy("close");
    await fetch(`/api/writers/briefs/${bid}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }).catch(() => null);
    setBusy(""); void load();
  }
  const song = (d.songs ?? []).find((s) => s.id === songId);
  const available = (d.songs ?? []).filter((s) => !(d.myPitches ?? []).some((p) => p.songId === s.id));

  return (
    <>
      <section className={`${card} p-5`} data-testid="brief-detail">
        <div className="flex flex-wrap items-start gap-3">
          <span className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 grid place-items-center shrink-0"><Clapperboard className="w-6 h-6 text-emerald-700" aria-hidden="true" /></span>
          <span className="flex-1 min-w-[12rem]">
            <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">Brief · {labelForUse(b.useType)}</p>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">{b.title}</h1>
            <p className="text-sm text-gray-500">{[b.company, b.poster?.name ? `posted by ${b.poster.name}` : null].filter(Boolean).join(" · ")}</p>
          </span>
          <span className="text-right text-sm"><b className="block text-gray-900 dark:text-white">{budgetText(b.budgetMin, b.budgetMax)}</b>{!open ? <span className="text-xs font-semibold text-gray-500">Closed</span> : closes && <span className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1"><Clock className="w-3 h-3" aria-hidden="true" />{closes}</span>}</span>
        </div>
        <p className="mt-4 whitespace-pre-wrap text-sm text-gray-800 dark:text-gray-200">{b.description}</p>
        {b.genres.length > 0 && <p className="mt-3 flex flex-wrap gap-1">{b.genres.map((g) => <span key={g} className="text-xs rounded-full bg-gray-100 dark:bg-zinc-800 px-2 py-0.5 text-gray-600 dark:text-gray-300">{g}</span>)}</p>}
        <details className="mt-4 text-xs text-gray-500"><summary className="cursor-pointer font-semibold">Pitch terms</summary><ul className="mt-1 list-disc pl-4">{BRIEF_TERMS.map((t) => <li key={t}>{t}</li>)}</ul></details>
        {d.isPoster && <div className="mt-4">{b.status === "open" ? <button type="button" disabled={!!busy} onClick={() => setStatus("closed")} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2">Close brief</button> : <button type="button" disabled={!!busy} onClick={() => setStatus("open")} className="rounded-full border border-emerald-600 text-emerald-700 text-sm font-bold px-4 py-2">Reopen brief</button>}</div>}
      </section>

      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}

      {d.isPoster ? (
        <section className={`${card} p-4`} data-testid="pitches">
          <h2 className="font-bold text-gray-900 dark:text-white">Pitches ({d.pitches?.length ?? 0})</h2>
          {(d.pitches ?? []).length === 0 && <p className="mt-2 text-sm text-gray-500">No pitches yet. Writers see new briefs on the Writers Room home and the Briefs board.</p>}
          {(d.pitches ?? []).map((p) => (
            <div key={p.id} className={`mt-3 rounded-xl border p-3 ${p.status === "shortlisted" ? "border-emerald-300 bg-emerald-50/50 dark:bg-emerald-900/10" : p.status === "declined" ? "border-gray-100 opacity-70" : "border-gray-100 dark:border-zinc-800"}`} data-testid="pitch-row">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm"><b className="text-gray-900 dark:text-white">{p.song.title}</b><span className="block text-xs text-gray-500">by {p.song.writers.join(", ")}{p.song.genre ? ` · ${p.song.genre}` : ""}</span></span><span className="text-xs font-semibold text-gray-600">{PITCH_STATUS[p.status] ?? p.status}</span></div>
              {p.message && <p className="mt-2 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">“{p.message}”</p>}
              {p.audio ? <audio controls preload="none" src={p.audio} className="mt-2 w-full" /> : <p className="mt-2 text-xs text-gray-500">Recording not available.</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {p.listingId && <Link href={`/licensing/deal/${p.listingId}`} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1"><BadgePoundSterling className="w-3.5 h-3.5" aria-hidden="true" />License now</Link>}
                {p.status !== "shortlisted" && <button type="button" disabled={!!busy} onClick={() => respond(p.id, "shortlisted")} className="rounded-full border border-emerald-600 text-emerald-700 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1"><Star className="w-3.5 h-3.5" aria-hidden="true" />Shortlist</button>}
                {p.pitcher && <button type="button" disabled={!!busy} onClick={() => chat(p.pitcher!.id, p.song.title)} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />Message</button>}
                {p.status !== "declined" && <button type="button" disabled={!!busy} onClick={() => respond(p.id, "declined")} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1"><X className="w-3.5 h-3.5" aria-hidden="true" />Not this time</button>}
              </div>
            </div>
          ))}
        </section>
      ) : (
        <section className={`${card} p-4`} data-testid="pitch-box">
          <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Send className="w-4 h-4 text-emerald-600" aria-hidden="true" />Pitch a song</h2>
          {(d.myPitches ?? []).length > 0 && <ul className="mt-2 space-y-1">{d.myPitches!.map((p) => <li key={p.id} className="text-sm flex items-center gap-1 text-gray-700 dark:text-gray-300"><Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />You pitched <b>{p.title}</b> · {PITCH_STATUS[p.status] ?? p.status}</li>)}</ul>}
          {!open ? <p className="mt-2 text-sm text-gray-500">This brief is closed.</p> : !d.canPitch ? (
            <div className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 p-4" data-testid="pitch-pro">
              <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1"><Crown className="w-4 h-4" aria-hidden="true" />Pitching to briefs is part of GRID Pro</p>
              <p className="text-sm text-amber-800 dark:text-amber-300 mt-1">Get your songs in front of film, TV, brands and artists, plus unlimited songs in the Writers Room.</p>
              <Link href="/pro" data-cta="writers-brief-pro" className="mt-3 inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">Go Pro</Link>
            </div>
          ) : available.length === 0 ? (
            <p className="mt-2 text-sm text-gray-500">{(d.songs ?? []).length ? "You've pitched all your ready songs." : "You can pitch songs from your Writers Room once everyone has signed the split sheet."} <Link href="/writers" className="text-emerald-700 font-bold">Writers Room</Link></p>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Song<select value={songId} onChange={(e) => { setSongId(e.target.value); setDemoId((d.songs ?? []).find((s) => s.id === e.target.value)?.demos[0]?.id ?? ""); }} className={`${input} mt-1 w-full`}><option value="">Choose a song</option>{available.map((s) => <option key={s.id} value={s.id}>{s.title}{s.listingId ? " (on GRID Licensing)" : ""}</option>)}</select></label>
                <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Recording<select value={demoId} onChange={(e) => setDemoId(e.target.value)} className={`${input} mt-1 w-full`} disabled={!song}>{(song?.demos ?? []).length === 0 ? <option value="">Upload a demo first</option> : song!.demos.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
              </div>
              <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Message (optional)<textarea maxLength={1000} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Why this song fits the brief" className={`${input} mt-1 w-full`} /></label>
              {song && !song.listingId && <p className="text-xs text-gray-500">Tip: publish the song on GRID Licensing so the poster can license it in one click.</p>}
              <button type="button" onClick={pitch} disabled={!!busy || !songId || !demoId} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-5 py-2 disabled:opacity-50">{busy === "pitch" ? "Sending…" : "Send pitch"}</button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
