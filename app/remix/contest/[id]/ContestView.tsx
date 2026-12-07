"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Clock, Flame, Gift, Heart, Lock, Medal, ShieldCheck, Trash2, Trophy, Upload, Users } from "lucide-react";
import { gbp } from "@/lib/posts/shop";
import { Msg, PlayCover, card } from "@/components/remix/bits";
import { enterLabel, prizeLine, type ContestCard } from "@/components/remix/Contests";
import { post, uploadFile } from "@/components/remix/upload";

type Person = { id: string; name: string } | null;
type Entry = { id: string; title: string; genre: string | null; bpm: number | null; remixer: Person; mine: boolean; votes: number; voted: boolean; places: string[]; listingId: string | null; status: string; playUrl: string | null };
type Data = { contest: ContestCard & { brief: string }; isHost: boolean; bought: boolean; canEnter: boolean; myEntries: number; maxEntries: number; track: { id: string; status: string; stemsPricePence: number } | null; entries: Entry[] };
type M = { ok: boolean; text: string } | null;

const PLACE: Record<string, { label: string; cls: string }> = {
  winner: { label: "Winner", cls: "bg-amber-500 text-white" },
  runner_up: { label: "Runner-up", cls: "bg-gray-800 text-white dark:bg-zinc-200 dark:text-zinc-900" },
  fan_favourite: { label: "Fan favourite", cls: "bg-rose-600 text-white" },
};
const dayText = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${Number(d)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].at(Number(m) - 1)} ${y}`; };

export default function ContestView({ id }: { id: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [d, setD] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  const [note, setNote] = useState<M>(null);
  const [busy, setBusy] = useState("");
  const confirmed = useRef(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/remix/contests/${id}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json()); else setMissing(true);
  }, [id]);
  useEffect(() => {
    const sid = sp.get("session_id");
    const t = setTimeout(async () => {
      if (sid && !confirmed.current) {
        confirmed.current = true;
        const r = await post("/api/remix/contests/confirm", { sessionId: sid });
        const j = r ? await r.json().catch(() => ({})) : {};
        setNote(j.live ? { ok: true, text: "Prize paid. Your contest is live: share it so producers enter." } : { ok: false, text: "We're still confirming your payment. Refresh in a minute." });
        router.replace(`/remix/contest/${id}`);
      }
      await load();
    }, 0);
    return () => clearTimeout(t);
  }, [id, load, router, sp]);

  async function vote(e: Entry) {
    setBusy(e.id); setNote(null);
    const r = await post(`/api/remix/contests/${id}/vote`, { submissionId: e.id });
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) return setNote({ ok: false, text: j.error || "Couldn't save your vote." });
    await load();
  }
  async function withdraw(e: Entry) {
    setBusy(e.id);
    const r = await fetch(`/api/remix/contests/${id}/entries?sid=${e.id}`, { method: "DELETE" }).catch(() => null);
    setBusy("");
    if (r?.ok) { setNote({ ok: true, text: "Entry withdrawn. You can send a new version." }); await load(); } else setNote({ ok: false, text: "Couldn't withdraw it." });
  }

  if (missing) return <p className={`${card} p-6 text-sm text-gray-600`}>This contest isn&apos;t available. <Link href="/remix/contests" className="font-bold text-emerald-700">See all contests</Link></p>;
  if (!d) return <div className={`${card} h-48 animate-pulse`} />;
  const c = d.contest;
  const open = c.phase === "open";
  const artist = c.host?.name ?? c.track?.artistName ?? "the artist";

  return (
    <div className="space-y-4">
      <section className="rounded-2xl overflow-hidden shadow-sm" data-testid="contest-hero">
        <div className="bg-gradient-to-r from-amber-400 via-orange-500 to-rose-600 text-white p-5 sm:p-6 flex flex-wrap items-center gap-5">
          <span className="hidden sm:grid w-20 h-20 rounded-2xl bg-white/20 place-items-center"><Trophy className="w-10 h-10" aria-hidden="true" /></span>
          <div className="flex-1 min-w-[14rem]">
            <span className="text-[11px] font-bold rounded bg-white/25 px-2 py-0.5">{c.phase === "announced" ? "RESULTS ARE IN" : c.phase === "judging" ? "CLOSED · JUDGING" : c.phase === "pending_payment" ? "WAITING FOR PRIZE PAYMENT" : c.phase === "cancelled" ? "CANCELLED" : `REMIX CONTEST${c.featured ? " · FEATURED" : ""}`}</span>
            <h1 className="text-2xl sm:text-3xl font-bold mt-2">{c.title}</h1>
            <p className="mt-1 text-white/95">Winner: <b>{prizeLine(c)}</b></p>
          </div>
          <div className="text-right">
            {open && <p className="text-sm font-bold flex items-center gap-1 justify-end"><Clock className="w-4 h-4" aria-hidden="true" />{c.timeLeft}</p>}
            <p className="text-sm">{c.entries} entr{c.entries === 1 ? "y" : "ies"}{c.fanVote ? ` · ${c.votes} vote${c.votes === 1 ? "" : "s"}` : ""}</p>
            {d.isHost ? <span className="mt-2 inline-block rounded-full bg-white/20 px-4 py-2 text-sm font-bold">Your contest</span>
              : open && !d.bought && c.track ? <Link href={`/remix/track/${c.track.id}#get`} className="mt-2 inline-block rounded-full bg-white text-orange-700 font-bold px-5 py-2.5" data-testid="enter-cta">{enterLabel(c)}</Link>
              : open && d.bought ? <a href="#enter" className="mt-2 inline-flex items-center gap-1 rounded-full bg-white text-orange-700 font-bold px-5 py-2.5"><Check className="w-4 h-4" aria-hidden="true" />You have the stems</a> : null}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 px-5 py-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-700 dark:text-gray-300">
          {c.prizePence > 0 && <span className="flex items-center gap-1"><ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />Prize money held by GRID until the winner is chosen</span>}
          <span className="flex items-center gap-1"><Users className="w-4 h-4 text-emerald-600" aria-hidden="true" />Winner picked by {artist}{c.fanVote ? " · Fan favourite by votes" : ""}</span>
          <span className="flex items-center gap-1"><Lock className="w-4 h-4 text-emerald-600" aria-hidden="true" />Entry = buying the stems (no separate entry fee)</span>
        </div>
      </section>
      <Msg m={note} />

      <div className="grid grid-cols-12 gap-4">
        <section className={`${card} p-5 col-span-12 lg:col-span-7 min-w-0`} data-testid="entries">
          <h2 className="font-bold text-lg text-gray-900 dark:text-white">Entries ({d.entries.length})</h2>
          {d.entries.length === 0 ? <p className="mt-2 text-sm text-gray-500">No entries yet.{open ? " Be the first." : ""}</p> : d.entries.map((e, i) => (
            <div key={e.id} className="mt-3 rounded-xl border border-gray-100 dark:border-zinc-800 p-3 flex flex-wrap sm:flex-nowrap items-center gap-3" data-testid="entry">
              <b className={`w-6 text-center ${i === 0 && e.votes > 0 ? "text-amber-500" : "text-gray-400"}`}>{i + 1}</b>
              <PlayCover id={e.id} url={e.playUrl} label={e.title} size="w-12 h-12" />
              <span className="flex-1 min-w-0">
                <b className="block truncate text-gray-900 dark:text-white">{e.title}</b>
                <span className="text-xs text-gray-500">{[e.remixer?.name, e.genre, e.bpm ? `${e.bpm} BPM` : null].filter(Boolean).join(" · ")}</span>
                {e.places.length > 0 && <span className="mt-1 flex flex-wrap gap-1">{e.places.map((p) => <span key={p} className={`text-[10px] font-bold rounded px-1.5 py-0.5 ${PLACE[p]?.cls ?? ""}`} data-testid={`place-${p}`}>{PLACE[p]?.label ?? p}</span>)}</span>}
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {e.listingId && <Link href={`/licensing/deal/${e.listingId}`} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5">License</Link>}
                {e.mine && open && <button type="button" onClick={() => withdraw(e)} disabled={!!busy} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-2.5 py-1.5 inline-flex items-center gap-1" aria-label={`Withdraw ${e.title}`}><Trash2 className="w-3.5 h-3.5" aria-hidden="true" />Withdraw</button>}
                {c.fanVote && (open && !e.mine && !d.isHost
                  ? <button type="button" onClick={() => vote(e)} disabled={!!busy} aria-pressed={e.voted} aria-label={`${e.voted ? "Remove your vote for" : "Vote for"} ${e.title}`} className={`rounded-full text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 ${e.voted ? "bg-rose-600 text-white" : "border border-rose-300 text-rose-700 dark:text-rose-400"}`} data-testid="vote"><Heart className="w-3.5 h-3.5" fill={e.voted ? "currentColor" : "none"} aria-hidden="true" />{e.votes}</button>
                  : <span className="text-xs font-bold text-rose-700 dark:text-rose-400 inline-flex items-center gap-1"><Heart className="w-3.5 h-3.5" aria-hidden="true" />{e.votes}</span>)}
              </span>
            </div>
          ))}
          {c.fanVote && open && <p className="mt-3 text-xs text-gray-500">One vote per member per entry. New accounts and blocked members can&apos;t vote.</p>}
        </section>

        <div className="col-span-12 lg:col-span-5 space-y-4">
          <section className={`${card} p-5`} data-testid="brief">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500">The brief</p>
            <p className="mt-2 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">{c.brief}</p>
            <ul className="mt-3 space-y-1.5 text-sm text-gray-800 dark:text-gray-200">
              <li className="flex gap-2"><Trophy className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" /><span><b>Winner:</b> {c.prizePence ? `${gbp(c.prizePence)} + ` : ""}official release</span></li>
              {c.runnersUp > 0 && <li className="flex gap-2"><Medal className="w-4 h-4 text-gray-400 shrink-0" aria-hidden="true" /><span><b>Runners-up ({c.runnersUp}):</b> official release</span></li>}
              {c.fanVote && <li className="flex gap-2"><Flame className="w-4 h-4 text-rose-500 shrink-0" aria-hidden="true" /><span><b>Fan favourite:</b> the entry with the most votes</span></li>}
            </ul>
            <p className="mt-3 text-xs text-gray-500">Closes {dayText(c.closesAt)}. Official remixes are split {c.track ? `${c.track.artistPct}% ${artist} / ${100 - c.track.artistPct}% remixer` : "artist / remixer"}.</p>
            {c.track && <Link href={`/remix/track/${c.track.id}`} className="mt-2 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Hear the original track</Link>}
          </section>
          {d.canEnter && c.track && <EnterForm trackId={c.track.id} left={d.maxEntries - d.myEntries} onDone={async (m) => { setNote(m); await load(); }} />}
          {!d.isHost && d.bought && open && !d.canEnter && <p className={`${card} p-4 text-sm text-gray-600`}>You have {d.maxEntries} entries in this contest. Withdraw one to send a new version.</p>}
          {d.isHost && <HostPanel d={d} reload={load} />}
        </div>
      </div>
    </div>
  );
}

function EnterForm({ trackId, left, onDone }: { trackId: string; left: number; onDone: (m: M) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<M>(null);
  async function send() {
    if (!file) return;
    setBusy(true); setMsg(null);
    const u = await uploadFile(trackId, "remix", file);
    if (!u.path) { setBusy(false); return setMsg({ ok: false, text: u.error ?? "Upload failed." }); }
    const r = await post(`/api/remix/tracks/${trackId}/submissions`, { title, path: u.path });
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: j.error || "Couldn't send it." });
    setTitle(""); setFile(null);
    await onDone({ ok: true, text: "You're in! Share your entry so fans vote for it." });
  }
  return (
    <section id="enter" className={`${card} p-5 scroll-mt-20`} data-testid="enter-form">
      <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">You&apos;re in the contest<Check className="w-3.5 h-3.5" aria-hidden="true" /></p>
      <h2 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-2 mt-1"><Upload className="w-5 h-5" aria-hidden="true" />Submit your entry</h2>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Entry title, e.g. Lagos Nights (Your Name Remix)" className="mt-3 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm" aria-label="Entry title" />
      <label className="mt-2 block rounded-lg border-2 border-dashed border-gray-300 dark:border-zinc-700 p-4 text-center text-sm text-gray-600 dark:text-gray-400 cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800">
        {file ? file.name : "Upload your remix (WAV or MP3)"}
        <input type="file" accept="audio/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="entry-file" />
      </label>
      <Msg m={msg} />
      <button type="button" disabled={busy || title.trim().length < 2 || !file} onClick={send} className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-60" data-testid="send-entry">{busy ? "Uploading…" : "Enter the contest"}</button>
      <p className="mt-2 text-xs text-gray-500">{left} entr{left === 1 ? "y" : "ies"} left · you can withdraw and replace an entry until the deadline · GRID members can hear entries</p>
    </section>
  );
}

function HostPanel({ d, reload }: { d: Data; reload: () => Promise<void> }) {
  const c = d.contest;
  const [winner, setWinner] = useState("");
  const [runners, setRunners] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<M>(null);
  async function act(path: "announce" | "cancel") {
    setBusy(true); setMsg(null);
    const r = await post(`/api/remix/contests/${c.id}/${path}`, path === "announce" ? { winner, runnersUp: runners } : {});
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: j.error || "Couldn't save." });
    setMsg({ ok: true, text: path === "announce" ? "Winners announced. Their remixes are now official on GRID Licensing." : j.refunded ? "Contest cancelled and your prize refunded." : j.note || "Contest cancelled." });
    await reload();
  }
  const pending = d.entries.filter((e) => e.status === "pending");
  if (c.phase === "judging") {
    return (
      <section className={`${card} p-5`} data-testid="judge">
        <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Contest closed · pick your winners</p>
        {pending.length === 0 ? <p className="mt-2 text-sm text-gray-600">Nobody entered.</p> : pending.map((e) => {
          const isW = winner === e.id, isR = runners.includes(e.id);
          return (
            <div key={e.id} className="mt-3 rounded-xl border border-gray-200 dark:border-zinc-700 p-3">
              <b className="block text-sm text-gray-900 dark:text-white">{e.title}</b>
              <span className="text-xs text-gray-500">{e.remixer?.name} · ♥ {e.votes}</span>
              <div className="mt-2 flex gap-2">
                <button type="button" aria-pressed={isW} onClick={() => { setWinner(e.id); setRunners(runners.filter((r) => r !== e.id)); }} className={`rounded-full text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 ${isW ? "bg-amber-500 text-white" : "border border-gray-300 dark:border-zinc-700"}`} data-testid="pick-winner"><Trophy className="w-3.5 h-3.5" aria-hidden="true" />Winner</button>
                {c.runnersUp > 0 && <button type="button" aria-pressed={isR} disabled={!isR && (runners.length >= c.runnersUp || isW)} onClick={() => setRunners(isR ? runners.filter((r) => r !== e.id) : [...runners, e.id])} className={`rounded-full text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-40 ${isR ? "bg-gray-800 text-white dark:bg-zinc-200 dark:text-zinc-900" : "border border-gray-300 dark:border-zinc-700"}`} data-testid="pick-runner"><Medal className="w-3.5 h-3.5" aria-hidden="true" />Runner-up</button>}
              </div>
            </div>
          );
        })}
        {pending.length > 0 && <p className="mt-3 rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 text-sm">The winner{c.prizePence ? <> gets <b>{gbp(c.prizePence)}</b> into their Earnings, and the winner</> : ""} and runners-up become <b>official remixes</b> on GRID Licensing with your {c.track?.artistPct ?? 50}/{100 - (c.track?.artistPct ?? 50)} split.</p>}
        <Msg m={msg} />
        {pending.length > 0 ? <button type="button" disabled={busy || !winner} onClick={() => act("announce")} className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 inline-flex items-center justify-center gap-1 disabled:opacity-60" data-testid="announce"><Gift className="w-4 h-4" aria-hidden="true" />{busy ? "Announcing…" : "Announce winners"}</button>
          : <button type="button" disabled={busy} onClick={() => act("cancel")} className="mt-3 w-full rounded-full border border-gray-300 dark:border-zinc-700 font-bold py-2.5">{c.prizePence ? "Cancel and refund my prize" : "Close the contest"}</button>}
      </section>
    );
  }
  if (c.phase === "open" || c.phase === "pending_payment") {
    return (
      <section className={`${card} p-5`} data-testid="host-open">
        <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Your contest</p>
        <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">{c.phase === "pending_payment" ? "The prize payment isn't finished, so the contest isn't live yet." : "Entries come in until the closing date. Then you pick the winner and runners-up here."}</p>
        {c.phase === "open" && c.track && <Link href={`/home?compose=remix&item=${c.track.id}`} className="mt-3 inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">Share in a post</Link>}
        <Msg m={msg} />
        {c.entries === 0 && <button type="button" disabled={busy} onClick={() => act("cancel")} className="mt-3 ml-2 rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2" data-testid="cancel-contest">{c.prizePence && c.phase === "open" ? "Cancel and refund" : "Cancel contest"}</button>}
      </section>
    );
  }
  return null;
}
