"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, EyeOff, Info, ShoppingBag, ThumbsDown, ThumbsUp, User } from "lucide-react";

export type CardProps = {
  type: "event" | "person" | "listing"; id: string; title: string; subtitle: string | null; image: string | null; href: string; badge: string | null;
  genres: string[]; genreLabels: string[]; sourceId: string | null; reasons: string[];
};
const KIND = { event: { label: "Event", Icon: CalendarDays }, person: { label: "Person", Icon: User }, listing: { label: "Marketplace", Icon: ShoppingBag } };

/** One JUKE recommendation, with "Why am I seeing this?" and feedback buttons. */
export default function JukeCard(c: CardProps) {
  const [done, setDone] = useState<null | "hide" | "not_for_me" | "more_like_this">(null);
  const [error, setError] = useState("");
  const send = async (action: "hide" | "not_for_me" | "more_like_this") => {
    setError("");
    const res = await fetch("/api/juke/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: c.type, id: c.id, action, genres: c.genres, sourceId: c.sourceId }) }).catch(() => null);
    if (!res?.ok) return setError("Couldn't save that. Try again.");
    setDone(action);
  };
  const undo = async () => {
    await fetch(`/api/juke/feedback?type=${c.type}&id=${encodeURIComponent(c.id)}`, { method: "DELETE" }).catch(() => null);
    setDone(null);
  };
  const { label, Icon } = KIND[c.type];
  if (done === "hide" || done === "not_for_me") {
    return (
      <li className="rounded-2xl border border-dashed border-gray-300 dark:border-zinc-700 p-4 text-sm text-gray-600 dark:text-gray-400 flex items-center justify-between gap-2" role="status">
        <span>{done === "hide" ? "Hidden. You won't see it again." : "Got it. You'll see less like this."}</span>
        <button type="button" onClick={undo} className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Undo</button>
      </li>
    );
  }
  return (
    <li className="group rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden flex flex-col">
      <Link href={c.href} className="block">
        <div className={`relative ${c.type === "person" ? "h-28" : "aspect-[16/9]"} bg-gradient-to-br from-emerald-700 to-zinc-900`}>
          {c.image && c.image.startsWith("https://") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.image} alt="" className={c.type === "person" ? "absolute left-4 bottom-[-28px] w-16 h-16 rounded-full object-cover ring-4 ring-white dark:ring-zinc-900" : "absolute inset-0 w-full h-full object-cover"} loading="lazy" />
          ) : (
            <span className={`absolute ${c.type === "person" ? "left-4 bottom-[-28px] w-16 h-16 rounded-full ring-4 ring-white dark:ring-zinc-900 bg-emerald-800 grid place-items-center text-xl font-bold text-white" : "inset-0 grid place-items-center text-emerald-200"}`} aria-hidden="true">{c.type === "person" ? c.title.slice(0, 1).toUpperCase() : <Icon className="w-10 h-10" />}</span>
          )}
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/55 text-white text-[11px] font-bold inline-flex items-center gap-1"><Icon className="w-3 h-3" aria-hidden="true" />{label}</span>
          {c.badge && <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-white text-gray-900 text-[11px] font-bold">{c.badge}</span>}
        </div>
      </Link>
      <div className={`p-4 flex-1 flex flex-col ${c.type === "person" ? "pt-9" : ""}`}>
        <Link href={c.href} className="font-bold text-gray-900 dark:text-white hover:text-emerald-700 line-clamp-2">{c.title}</Link>
        {c.subtitle && <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2">{c.subtitle}</p>}
        {c.genreLabels.length > 0 && <p className="mt-1 flex flex-wrap gap-1">{c.genreLabels.slice(0, 3).map((g) => <span key={g} className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">{g}</span>)}</p>}
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-emerald-700 list-none"><Info className="w-3.5 h-3.5" aria-hidden="true" />Why am I seeing this?</summary>
          <ul className="mt-1.5 space-y-0.5 text-xs text-gray-700 dark:text-gray-300 list-disc pl-5">{c.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="mt-1 text-[11px] text-gray-500">JUKE only uses what&apos;s on GRID: your genres and city, who you follow and what you tell it here.</p>
        </details>
        <div className="mt-auto pt-3 flex items-center gap-1 border-t border-gray-100 dark:border-zinc-800">
          <button type="button" onClick={() => send("more_like_this")} aria-pressed={done === "more_like_this"} className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold ${done === "more_like_this" ? "bg-emerald-600 text-white" : "text-gray-600 dark:text-gray-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"}`}><ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />{done === "more_like_this" ? "Noted" : "More like this"}</button>
          <button type="button" onClick={() => send("not_for_me")} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800"><ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />Not for me</button>
          <button type="button" onClick={() => send("hide")} aria-label={`Hide ${c.title}`} className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-800"><EyeOff className="w-3.5 h-3.5" aria-hidden="true" />Hide</button>
        </div>
        {error && <p role="alert" className="text-xs text-red-600 mt-1">{error}</p>}
      </div>
    </li>
  );
}
