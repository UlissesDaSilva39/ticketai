"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Headphones, Play, RotateCcw, SkipForward, Ticket } from "lucide-react";
import { gbp } from "@/lib/live/session-money";

type Slot = { id: string; title: string; artist: string; state: "queued" | "playing" | "played" | "skipped"; mine: boolean; url: string | null };
const STATE: Record<Slot["state"], string> = { playing: "Now playing", queued: "In the queue", played: "Played", skipped: "Skipped · refunded" };

/** A&R feedback slots: the queue, booking a slot, and (host) playing them in order. */
export default function SessionSlots({ streamId, slotPence, ended, signedIn, isHost, canBook, hostName }: { streamId: string; slotPence: number; ended: boolean; signedIn: boolean; isHost: boolean; canBook: boolean; hostName: string }) {
  const router = useRouter();
  const [data, setData] = useState<{ slots: Slot[]; taken: number; total: number } | null>(null);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const r = await fetch(`/api/live/${streamId}/slots`, { cache: "no-store" });
      if (r.ok) setData(await r.json());
    } catch {
      /* next tick */
    } finally {
      loading.current = false;
    }
  }, [streamId]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => document.visibilityState === "visible" && load(), 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  async function book(e: React.FormEvent) {
    e.preventDefault();
    if (!signedIn) return router.push(`/login?redirect=${encodeURIComponent(`/live/${streamId}`)}`);
    setBusy("book");
    setError("");
    const r = await fetch(`/api/live/${streamId}/buy`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "slot", trackTitle: title, trackUrl: url }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && d.url) return window.location.assign(d.url); // Stripe Checkout
    setBusy("");
    setError(d.error || "Couldn't start checkout. You haven't been charged.");
  }

  async function act(s: Slot, state: "playing" | "played" | "skipped") {
    setBusy(s.id);
    setError("");
    const r = await fetch(`/api/live/${streamId}/slots/${s.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ state }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) setError(d.error || "Couldn't save. Try again.");
    load();
  }

  const left = data ? Math.max(0, data.total - data.taken) : 0;
  const mineBooked = data?.slots.some((s) => s.mine && s.state !== "skipped");
  return (
    <div className="flex flex-col h-[440px]">
      <div className="px-4 pt-3 flex items-center justify-between text-xs font-bold text-gray-500"><span>Feedback queue</span>{data && <span>{data.taken} of {data.total} booked</span>}</div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2" role="list" aria-label="Feedback queue">
        {data === null && <p className="text-sm text-gray-500 text-center py-6">Loading…</p>}
        {data?.slots.length === 0 && <p className="text-sm text-gray-500 text-center py-6">{isHost ? "No slots booked yet." : `Be the first: ${hostName} plays your track live and gives feedback.`}</p>}
        {data?.slots.map((s) => (
          <div key={s.id} role="listitem" className={`rounded-xl border px-3 py-2 text-sm ${s.state === "playing" ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"} ${s.state === "played" || s.state === "skipped" ? "opacity-70" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 min-w-0"><Headphones className="w-4 h-4 text-emerald-600 flex-none" aria-hidden="true" /><span className="truncate text-gray-900 dark:text-white"><b>{s.title}</b> · {s.mine ? "You" : s.artist}</span></span>
              <span className={`text-[11px] font-bold flex-none ${s.state === "playing" ? "text-emerald-700 dark:text-emerald-400" : "text-gray-500"}`}>{STATE[s.state]}</span>
            </div>
            {s.url && <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"><ExternalLink className="w-3 h-3" aria-hidden="true" />Open track</a>}
            {isHost && !ended && (s.state === "queued" || s.state === "playing") && (
              <div className="mt-2 flex flex-wrap gap-2">
                {s.state === "queued" && <button type="button" disabled={!!busy} onClick={() => act(s, "playing")} className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200"><Play className="w-3.5 h-3.5" aria-hidden="true" />Play now</button>}
                <button type="button" disabled={!!busy} onClick={() => act(s, "played")} className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-600 text-white"><Check className="w-3.5 h-3.5" aria-hidden="true" />Played</button>
                <button type="button" disabled={!!busy} onClick={() => confirm(`Skip "${s.title}"? The artist is refunded in full.`) && act(s, "skipped")} className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border border-gray-300 dark:border-zinc-700 text-gray-600 dark:text-gray-300"><SkipForward className="w-3.5 h-3.5" aria-hidden="true" />Skip (refund)</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {error && <p role="alert" className="px-3 pb-1 text-xs text-red-600">{error}</p>}
      {ended ? (
        <p className="px-4 py-3 text-sm text-gray-500 border-t border-gray-100 dark:border-zinc-800">Feedback slots are closed.</p>
      ) : isHost ? (
        <p className="px-4 py-3 text-xs text-gray-500 border-t border-gray-100 dark:border-zinc-800">You earn 85% of each slot when you mark it Played. Skipped or unplayed slots are refunded.</p>
      ) : mineBooked ? (
        <p className="px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 border-t border-gray-100 dark:border-zinc-800">You&apos;re in the queue. Stay tuned!</p>
      ) : left === 0 && data ? (
        <p className="px-4 py-3 text-sm text-gray-500 border-t border-gray-100 dark:border-zinc-800">All slots are taken.</p>
      ) : canBook ? (
        <form onSubmit={book} className="p-3 border-t border-gray-100 dark:border-zinc-800 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="sr-only" htmlFor="slot-title">Track name</label>
            <input id="slot-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Track name" className="min-w-0 px-3 py-2 rounded-full border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm" />
            <label className="sr-only" htmlFor="slot-url">Track link</label>
            <input id="slot-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https:// link" className="min-w-0 px-3 py-2 rounded-full border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm" />
          </div>
          <button type="submit" disabled={busy === "book"} className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"><Ticket className="w-4 h-4" aria-hidden="true" />{busy === "book" ? "Opening checkout…" : `Book a slot · ${gbp(slotPence)}`}</button>
          <p className="text-[11px] text-gray-500 inline-flex items-center gap-1"><RotateCcw className="w-3 h-3" aria-hidden="true" />{left} left · full refund if your track isn&apos;t played.</p>
        </form>
      ) : (
        <p className="px-4 py-3 text-sm text-gray-500 border-t border-gray-100 dark:border-zinc-800">Get a ticket to book a feedback slot.</p>
      )}
    </div>
  );
}
