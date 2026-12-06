"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

export const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const GRADS = ["from-amber-400 to-rose-600", "from-sky-400 to-indigo-700", "from-emerald-400 to-emerald-800", "from-fuchsia-400 to-purple-800", "from-orange-300 to-red-700", "from-teal-300 to-cyan-800"];
export const grad = (id: string) => GRADS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADS.length];

// Only one track plays at a time across the page.
let current: HTMLAudioElement | null = null;

/** Gradient (or cover image) square with a play / pause button for a signed audio link. */
export function PlayCover({ id, url, cover, size = "w-14 h-14", label, round = "rounded-lg" }: { id: string; url: string | null; cover?: string | null; size?: string; label: string; round?: string }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => { ref.current?.pause(); }, []);
  function toggle() {
    if (!url) return;
    if (!ref.current) {
      ref.current = new Audio(url);
      ref.current.addEventListener("ended", () => setPlaying(false));
      ref.current.addEventListener("pause", () => setPlaying(false));
      ref.current.addEventListener("play", () => setPlaying(true));
    }
    if (playing) ref.current.pause();
    else { if (current && current !== ref.current) current.pause(); current = ref.current; void ref.current.play().catch(() => setPlaying(false)); }
  }
  const Icon = playing ? Pause : Play;
  return (
    <button type="button" onClick={toggle} disabled={!url} aria-label={url ? `${playing ? "Pause" : "Play"} ${label}` : `${label} (no preview yet)`}
      className={`${size} ${round} shrink-0 grid place-items-center bg-gradient-to-br ${grad(id)} bg-cover bg-center disabled:cursor-default`}
      style={cover ? { backgroundImage: `url(${cover})` } : undefined}>
      <Icon className="w-6 h-6 text-white drop-shadow" fill="currentColor" aria-hidden="true" />
    </button>
  );
}

export function Msg({ m }: { m: { ok: boolean; text: string } | null }) {
  if (!m) return null;
  return <p role={m.ok ? "status" : "alert"} className={`mt-2 text-sm ${m.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600"}`}>{m.text}</p>;
}

/** Non-playing cover that links somewhere (lists). */
export function CoverLink({ id, href, cover, label }: { id: string; href: string; cover: string | null; label: string }) {
  return (
    <a href={href} aria-label={`Open ${label}`} className={`w-14 h-14 rounded-lg shrink-0 grid place-items-center bg-gradient-to-br ${grad(id)} bg-cover bg-center`} style={cover ? { backgroundImage: `url(${cover})` } : undefined}>
      <Play className="w-6 h-6 text-white drop-shadow" fill="currentColor" aria-hidden="true" />
    </a>
  );
}
