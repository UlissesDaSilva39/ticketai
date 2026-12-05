"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, Heart, Megaphone, MessageCircle, Pause, Play, Shuffle } from "lucide-react";

type Track = { id: string; title: string; artist: string; authorId: string; authorName: string; username: string | null; cover: string | null; audio: string; likes: number; liked: boolean; isNew: boolean; mine: boolean };
type Tab = "following" | "trending";

const GRADIENTS = ["from-amber-400 to-rose-600", "from-sky-400 to-indigo-700", "from-emerald-400 to-emerald-800", "from-fuchsia-400 to-purple-800", "from-orange-300 to-red-700", "from-teal-300 to-cyan-700"];
const grad = (id: string) => GRADIENTS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADIENTS.length];
const safeAudio = (u: string) => /^https:\/\//i.test(u) || u.startsWith("/");
const fmt = (s: number) => (Number.isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "");

function Cover({ t, className }: { t: Track; className: string }) {
  const [broken, setBroken] = useState(false);
  if (t.cover && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={t.cover} alt="" onError={() => setBroken(true)} className={`${className} block object-cover`} />;
  }
  return <span className={`${className} block bg-gradient-to-br ${grad(t.id)}`} aria-hidden="true" />;
}

/** "Your GRID Mix": a Spotify-style playlist of tracks posted on GRID, on the Messages home. */
export default function GridMix() {
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tab, setTab] = useState<Tab>("following");
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [note, setNote] = useState("");
  const [queue, setQueue] = useState<string[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState({ at: 0, len: 0 });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/messages/mix?tab=${tab}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live) return;
        const list: Track[] = (d?.tracks ?? []).filter((t: Track) => safeAudio(t.audio));
        // Nobody you follow has posted a track yet: show what's trending instead.
        if (tab === "following" && list.length === 0) {
          setNote(d?.followsAnyone ? "No new tracks from people you follow yet. Here's what's trending on GRID." : "Follow artists to fill your Mix. Here's what's trending on GRID.");
          setTab("trending");
          return;
        }
        setTracks(list);
      })
      .catch(() => live && setTracks([]));
    return () => { live = false; };
  }, [tab]);

  const byId = (id: string | null) => tracks?.find((t) => t.id === id) ?? null;
  const now = byId(current);

  function start(id: string, order: string[]) {
    const t = byId(id);
    const a = audioRef.current;
    if (!t || !a) return;
    setQueue(order);
    setCurrent(id);
    a.src = t.audio;
    a.play().catch(() => setPlaying(false));
  }
  function toggle(id?: string) {
    const a = audioRef.current;
    if (!a || !tracks?.length) return;
    const target = id ?? current ?? tracks[0].id;
    if (target === current) {
      if (a.paused) a.play().catch(() => undefined);
      else a.pause();
      return;
    }
    start(target, tracks.map((t) => t.id));
  }
  function shuffle() {
    if (!tracks?.length) return;
    const order = tracks.map((t) => t.id);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    start(order[0], order);
  }
  function next() {
    const i = queue.indexOf(current ?? "");
    if (i >= 0 && i + 1 < queue.length) start(queue[i + 1], queue);
    else setPlaying(false);
  }

  async function like(t: Track) {
    setTracks((xs) => xs?.map((x) => (x.id === t.id ? { ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) } : x)) ?? null);
    const r = await fetch("/api/posts/like", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: t.id }) }).catch(() => null);
    if (!r?.ok) setTracks((xs) => xs?.map((x) => (x.id === t.id ? { ...x, liked: t.liked, likes: t.likes } : x)) ?? null);
  }

  async function chat(t: Track, kind: "message" | "book") {
    setBusy(`${kind}:${t.id}`);
    setErr("");
    const r = await fetch("/api/messages/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ otherUserId: t.authorId }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(null);
    if (r?.ok && j.conversationId) {
      const draft = kind === "book"
        ? `Hi ${t.authorName}, I heard "${t.title}" on GRID and I'd like to book you. Are you available?`
        : `Hi ${t.authorName}, I just heard "${t.title}" on GRID. Love it!`;
      router.push(`/messages/${j.conversationId}?draft=${encodeURIComponent(draft)}`);
    } else setErr(j.error || "Couldn't start the chat.");
  }

  const total = tracks?.length ?? 0;
  const btn = "rounded-full border border-gray-300 dark:border-zinc-700 hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-60";

  return (
    <section className="rounded-xl overflow-hidden border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-left" data-testid="grid-mix" aria-label="Your GRID Mix">
      <audio
        ref={audioRef}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={next}
        onTimeUpdate={(e) => setTime({ at: e.currentTarget.currentTime, len: e.currentTarget.duration })}
        onError={() => setPlaying(false)}
      />
      <div className="bg-gradient-to-br from-emerald-600 via-emerald-800 to-zinc-900 p-4 text-white flex items-end gap-4">
        <div className="grid grid-cols-2 w-20 h-20 sm:w-24 sm:h-24 rounded-lg overflow-hidden shadow-lg shrink-0 bg-emerald-900">
          {(tracks ?? []).slice(0, 4).map((t) => <Cover key={t.id} t={t} className="w-full h-full" />)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-200">Playlist · updated live</p>
          <h3 className="text-xl sm:text-2xl font-black leading-tight">Your GRID Mix</h3>
          <p className="text-xs text-emerald-100">
            {tab === "following" ? "Fresh tracks posted by people you follow" : "The most-hyped tracks on GRID this month"}
            {total > 0 && ` · ${total} track${total === 1 ? "" : "s"}`}
          </p>
        </div>
      </div>

      <div className="px-4 py-3 flex flex-wrap items-center gap-3 border-b border-gray-100 dark:border-zinc-800">
        <button type="button" onClick={() => toggle()} disabled={!total} className="w-11 h-11 rounded-full bg-emerald-500 hover:bg-emerald-600 grid place-items-center shadow disabled:opacity-50" aria-label={playing ? "Pause" : "Play all"} data-testid="mix-play">
          {playing ? <Pause className="w-5 h-5 text-white fill-white" /> : <Play className="w-5 h-5 text-white fill-white ml-0.5" />}
        </button>
        <button type="button" onClick={shuffle} disabled={!total} className="p-1 text-gray-500 hover:text-emerald-700 disabled:opacity-50" aria-label="Shuffle play"><Shuffle className="w-5 h-5" /></button>
        <div className="ml-auto flex gap-1 text-xs font-bold" role="tablist">
          {(["following", "trending"] as Tab[]).map((x) => (
            <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => { setNote(""); setTracks(null); setTab(x); }} className={`rounded-full px-3 py-1 ${tab === x ? "bg-emerald-700 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800"}`}>
              {x === "following" ? "Following" : "Trending on GRID"}
            </button>
          ))}
        </div>
      </div>

      {note && <p className="px-4 pt-3 text-xs text-gray-500" data-testid="mix-note">{note}</p>}
      {tracks === null ? (
        <p className="px-4 py-6 text-sm text-gray-500">Loading tracks…</p>
      ) : total === 0 ? (
        <p className="px-4 py-6 text-sm text-gray-500">No tracks on GRID yet. Be the first: post a track from Home.</p>
      ) : (
        <ol className="max-h-[420px] overflow-y-auto" data-testid="mix-tracks">
          {tracks.map((t, i) => {
            const on = t.id === current;
            return (
              <li key={t.id} className={`group flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 text-sm ${on ? "bg-emerald-50 dark:bg-emerald-900/20" : "hover:bg-gray-50 dark:hover:bg-zinc-800/60"}`}>
                <button type="button" onClick={() => toggle(t.id)} className="relative w-9 h-9 shrink-0 rounded overflow-hidden" aria-label={on && playing ? `Pause ${t.title}` : `Play ${t.title}`}>
                  <Cover t={t} className="w-9 h-9" />
                  <span className={`absolute inset-0 grid place-items-center bg-black/40 text-white ${on ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
                    {on && playing ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
                  </span>
                </button>
                <span className="hidden sm:block w-4 text-right text-xs text-gray-400" aria-hidden="true">{i + 1}</span>
                <span className="flex-1 min-w-0">
                  <b className={`block truncate ${on ? "text-emerald-700 dark:text-emerald-400" : "text-gray-900 dark:text-white"}`}>
                    {t.title}
                    {t.isNew && <span className="ml-1.5 text-[9px] font-bold uppercase bg-emerald-600 text-white rounded px-1 py-0.5 align-middle">New</span>}
                  </b>
                  {t.username ? <Link href={`/u/${t.username}`} className="block truncate text-xs text-gray-500 hover:underline">{t.artist}</Link> : <span className="block truncate text-xs text-gray-500">{t.artist}</span>}
                </span>
                {on && fmt(time.len) && <span className="hidden md:block text-xs text-gray-500 whitespace-nowrap">{fmt(time.at)} / {fmt(time.len)}</span>}
                <button type="button" onClick={() => like(t)} className="flex items-center gap-1 text-xs text-gray-500 hover:text-emerald-700" aria-pressed={t.liked} aria-label={t.liked ? "Remove hype" : "Hype this track"}>
                  <Heart className={`w-4 h-4 ${t.liked ? "text-emerald-600 fill-emerald-600" : ""}`} />
                  <span className="hidden sm:inline w-6 text-left">{t.likes > 0 ? t.likes : ""}</span>
                </button>
                {!t.mine && (
                  <span className="flex gap-1">
                    <button type="button" onClick={() => chat(t, "message")} disabled={!!busy} className={`${btn} p-1.5`} aria-label={`Message ${t.authorName}`} title="Message"><MessageCircle className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => chat(t, "book")} disabled={!!busy} className={`${btn} px-2 py-1 text-[11px] font-bold flex items-center gap-1`} aria-label={`Book ${t.authorName}`}>
                      <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" /><span className="hidden sm:inline">{busy === `book:${t.id}` ? "…" : "Book"}</span>
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {err && <p role="alert" className="px-4 pb-2 text-xs text-red-600">{err} <Link href="/pro" className="underline">See plans</Link></p>}
      {now && (
        <p className="sr-only" aria-live="polite">{playing ? `Playing ${now.title} by ${now.artist}` : ""}</p>
      )}

      <div className="bg-gray-50 dark:bg-zinc-800/50 px-4 py-3 flex flex-wrap items-center gap-3 text-xs border-t border-gray-100 dark:border-zinc-800">
        <Megaphone className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
        <span className="flex-1 min-w-[12rem] text-gray-700 dark:text-gray-300"><b>Get your track on GRID Mix.</b> Post it, then Boost it into Trending for everyone.</span>
        <Link href="/boost" data-cta="mix-boost" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1">Boost a track</Link>
      </div>
    </section>
  );
}
