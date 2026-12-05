"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";

const KEY = "grid:news-toast:last";
export type Toast = { title: string; body: string; cta: string; href: string };
const TOASTS: Toast[] = [
  { title: "Host a paid GRID Session", body: "Run a live masterclass or A&R session and keep 90% of ticket sales.", cta: "Host a session", href: "/sessions/new" },
  { title: "Get your track into Trending", body: "Boost a track and it plays first on everyone's GRID Mix.", cta: "Boost a track", href: "/boost" },
  { title: "Sell your gear and beats", body: "List it on the GRID Marketplace with buyer protection built in.", cta: "Start selling", href: "/marketplace" },
];

/** A small "New on GRID" pop-up: at most once a day, closes with ×, never blocks the page. */
export default function NewsToast({ items = TOASTS, storageKey = KEY }: { items?: Toast[]; storageKey?: string }) {
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    let last = 0;
    try { last = Number(localStorage.getItem(storageKey) || 0); } catch { return; }
    if (Date.now() - last < 864e5) return;
    const t = setTimeout(() => {
      setToast(items[Math.floor(Date.now() / 864e5) % items.length]);
      try { localStorage.setItem(storageKey, String(Date.now())); } catch {}
    }, 2500);
    return () => clearTimeout(t);
  }, [items, storageKey]);

  if (!toast) return null;
  return (
    <div role="status" className="fixed bottom-24 lg:bottom-5 left-4 right-4 sm:right-auto sm:w-80 z-40 rounded-xl bg-zinc-900 text-white shadow-2xl p-4" data-testid="news-toast">
      <button type="button" onClick={() => setToast(null)} className="absolute top-3 right-3 text-zinc-400 hover:text-white" aria-label="Close"><X className="w-4 h-4" /></button>
      <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-400">New on GRID</p>
      <p className="mt-1 font-bold pr-6">{toast.title}</p>
      <p className="text-xs text-zinc-300 mt-1">{toast.body}</p>
      <Link href={toast.href} onClick={() => setToast(null)} className="mt-3 inline-block rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold px-3 py-1.5">{toast.cta}</Link>
    </div>
  );
}
