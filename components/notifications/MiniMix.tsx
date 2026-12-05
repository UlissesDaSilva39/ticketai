"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Pause, Play } from "lucide-react";

type Track = { id: string; title: string; artist: string; cover: string | null; audio: string };
const GRADIENTS = ["from-amber-400 to-rose-600", "from-sky-400 to-indigo-700", "from-emerald-400 to-emerald-800", "from-fuchsia-400 to-purple-800", "from-orange-300 to-red-700", "from-teal-300 to-cyan-700"];
const grad = (id: string) => GRADIENTS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADIENTS.length];
const safeAudio = (u: string) => /^https:\/\//i.test(u) || u.startsWith("/");

/** A small "Your GRID Mix": the newest tracks, playable here; the full playlist lives on Messages. */
export default function MiniMix() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [trending, setTrending] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let live = true;
    const get = (tab: string) => fetch(`/api/messages/mix?tab=${tab}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    void (async () => {
      let list: Track[] = ((await get("following"))?.tracks ?? []).filter((t: Track) => safeAudio(t.audio));
      let tr = false;
      if (!list.length) { list = ((await get("trending"))?.tracks ?? []).filter((t: Track) => safeAudio(t.audio)); tr = true; }
      if (live) { setTracks(list.slice(0, 5)); setTrending(tr); }
    })();
    return () => { live = false; };
  }, []);

  if (!tracks || tracks.length === 0) return null;

  function toggle(t: Track) {
    const a = audio.current;
    if (!a) return;
    if (current === t.id) { if (a.paused) a.play().catch(() => undefined); else a.pause(); return; }
    setCurrent(t.id);
    a.src = t.audio;
    a.play().catch(() => setPlaying(false));
  }
  const first = tracks[0];

  return (
    <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm overflow-hidden" data-testid="mini-mix" aria-label="Your GRID Mix">
      <audio ref={audio} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
      <div className="bg-gradient-to-br from-emerald-600 via-emerald-800 to-zinc-900 p-3 text-white flex items-center gap-3">
        <button type="button" onClick={() => toggle(current ? tracks.find((t) => t.id === current) ?? first : first)} className="w-10 h-10 shrink-0 rounded-full bg-emerald-400 hover:bg-emerald-300 grid place-items-center" aria-label={playing ? "Pause" : "Play your GRID Mix"}>
          {playing ? <Pause className="w-5 h-5 fill-white" /> : <Play className="w-5 h-5 fill-white ml-0.5" />}
        </button>
        <span className="min-w-0"><b className="block leading-tight">Your GRID Mix</b><span className="block text-[11px] text-emerald-100 truncate">{trending ? "Trending tracks on GRID" : "New tracks from people you follow"}</span></span>
      </div>
      <ol>
        {tracks.map((t) => {
          const on = t.id === current;
          return (
            <li key={t.id}>
              <button type="button" onClick={() => toggle(t)} className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-left ${on ? "bg-emerald-50 dark:bg-emerald-900/20" : "hover:bg-gray-50 dark:hover:bg-zinc-800"}`} aria-label={on && playing ? `Pause ${t.title}` : `Play ${t.title}`}>
                {t.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.cover} alt="" className="w-8 h-8 shrink-0 rounded object-cover" />
                ) : (
                  <span className={`block w-8 h-8 shrink-0 rounded bg-gradient-to-br ${grad(t.id)}`} aria-hidden="true" />
                )}
                <span className="flex-1 min-w-0"><b className={`block truncate ${on ? "text-emerald-700 dark:text-emerald-400" : "text-gray-900 dark:text-white"}`}>{t.title}</b><span className="block text-xs text-gray-500 truncate">{t.artist}</span></span>
                {on && playing ? <Pause className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <Play className="w-4 h-4 shrink-0 text-gray-400" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ol>
      <Link href="/messages" className="block border-t border-gray-100 dark:border-zinc-800 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Open full playlist →</Link>
    </section>
  );
}
