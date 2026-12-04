"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronUp, EyeOff, Sparkles } from "lucide-react";
import { QUESTION_MAX, type Question } from "@/lib/live/sessions";
import { gbp } from "@/lib/live/session-money";

/** The session's Q&A: ask, vote questions up, and (host) mark them answered. */
export default function SessionQA({ streamId, ended, signedIn, isHost, loginHref, priorityPence = null, canPay = false }: { streamId: string; ended: boolean; signedIn: boolean; isHost: boolean; loginHref: string; priorityPence?: number | null; canPay?: boolean }) {
  const router = useRouter();
  const [qs, setQs] = useState<Question[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [priority, setPriority] = useState(false);
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const r = await fetch(`/api/live/${streamId}/questions`, { cache: "no-store" });
      if (r.ok) setQs((await r.json()).questions ?? []);
    } catch {
      /* offline: next tick */
    } finally {
      loading.current = false;
    }
  }, [streamId]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => document.visibilityState === "visible" && load(), 4000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (body.length < 3) return setError("Write your question (at least 3 characters).");
    setBusy("ask");
    setError("");
    // Priority question: pay first (Stripe), then it goes to the top of the queue.
    if (priority && priorityPence) {
      const pr = await fetch(`/api/live/${streamId}/buy`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "priority", question: body }) }).catch(() => null);
      const pd = pr ? await pr.json().catch(() => ({})) : {};
      if (pr?.ok && pd.url) return window.location.assign(pd.url);
      setBusy("");
      return setError(pd.error || "Couldn't start checkout. You haven't been charged.");
    }
    const r = await fetch(`/api/live/${streamId}/questions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r || !r.ok) return setError(d.error || "Couldn't send. Try again.");
    setText("");
    load();
  }

  async function act(q: Question, method: "POST" | "PATCH", body?: Record<string, unknown>) {
    setBusy(q.id);
    setError("");
    const r = await fetch(`/api/live/${streamId}/questions/${q.id}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r || !r.ok) return setError(d.error || "Couldn't save. Try again.");
    if (method === "POST") setQs((list) => (list ?? []).map((x) => (x.id === q.id ? { ...x, voted: d.voted, votes: d.votes } : x)));
    load();
  }

  const open = (qs ?? []).filter((q) => !q.answered).length;
  return (
    <div className="flex flex-col h-[440px]">
      <div className="flex-1 overflow-y-auto p-3 space-y-2" aria-label="Questions" role="list">
        {qs === null && <p className="text-sm text-gray-500 text-center py-6">Loading questions…</p>}
        {qs?.length === 0 && <p className="text-sm text-gray-500 text-center py-6">{isHost ? "No questions yet. Ask the room what they'd like to know." : "No questions yet. Ask the first one."}</p>}
        {qs?.map((q) => (
          <div key={q.id} role="listitem" className={`rounded-lg border p-2.5 flex gap-2 ${q.answered ? "border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-950 opacity-80" : q.priority ? "border-2 border-amber-300 bg-amber-50 dark:bg-amber-900/20" : "border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"}`}>
            <button
              type="button"
              onClick={() => (signedIn ? act(q, "POST") : router.push(loginHref))}
              disabled={busy === q.id || q.mine || isHost}
              aria-pressed={q.voted}
              aria-label={`${q.voted ? "Remove your vote" : "Vote up"}: ${q.body} (${q.votes} votes)`}
              title={q.mine ? "Your question" : isHost ? `${q.votes} votes` : q.voted ? "Remove your vote" : "Vote up"}
              className={`flex-none w-9 flex flex-col items-center justify-center text-xs font-bold rounded-md border py-0.5 transition-colors disabled:cursor-default ${q.voted ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300" : "border-gray-200 dark:border-zinc-700 text-gray-600 dark:text-gray-300 enabled:hover:border-emerald-500"}`}
            >
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              {q.votes}
            </button>
            <div className="flex-1 min-w-0">
              {q.priority && !q.answered && <p className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300 inline-flex items-center gap-1"><Sparkles className="w-3 h-3" aria-hidden="true" />{ended ? "Priority · not answered, refunded" : "Priority · answered next"}</p>}
              <p className="text-sm text-gray-900 dark:text-white break-words">{q.body}</p>
              <p className="text-[11px] text-gray-500 flex flex-wrap items-center gap-x-2">
                <span>{q.mine ? "You" : q.name}</span>
                {q.answered && <span className="font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-0.5"><Check className="w-3 h-3" aria-hidden="true" />Answered</span>}
              </p>
              {isHost && !ended && (
                <div className="mt-1.5 flex gap-2">
                  <button type="button" disabled={busy === q.id} onClick={() => act(q, "PATCH", { answered: !q.answered })} className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline">{q.answered ? "Mark not answered" : "Mark answered"}</button>
                  <button type="button" disabled={busy === q.id} onClick={() => confirm(q.priority ? "Hide this priority question? The asker is refunded in full." : "Hide this question for everyone?") && act(q, "PATCH", { hidden: true })} className="text-[11px] font-bold text-gray-500 hover:text-red-600 inline-flex items-center gap-0.5"><EyeOff className="w-3 h-3" aria-hidden="true" />{q.priority && !q.answered ? "Hide & refund" : "Hide"}</button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {error && <p role="alert" className="px-3 pb-1 text-xs text-red-600">{error}</p>}
      {ended ? (
        <p className="px-4 py-3 text-sm text-gray-500 border-t border-gray-100 dark:border-zinc-800">Questions are closed.</p>
      ) : isHost ? (
        <p className="px-4 py-3 text-xs text-gray-500 border-t border-gray-100 dark:border-zinc-800">{open} open question{open === 1 ? "" : "s"}. The most voted are at the top.</p>
      ) : signedIn ? (
        <form onSubmit={ask} className="p-3 border-t border-gray-100 dark:border-zinc-800 space-y-2">
          <div className="flex gap-2">
            <label htmlFor="qa-ask" className="sr-only">Your question</label>
            <input id="qa-ask" value={text} onChange={(e) => setText(e.target.value)} maxLength={QUESTION_MAX} placeholder="Ask the host a question…" className="flex-1 min-w-0 px-3 py-2 rounded-full border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm" />
            <button type="submit" disabled={busy === "ask"} className="px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60">{priority && priorityPence ? `Pay ${gbp(priorityPence)}` : "Ask"}</button>
          </div>
          {priorityPence && canPay ? (
            <>
              <label className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-1.5 text-sm cursor-pointer ${priority ? "border-amber-300 bg-amber-50 dark:bg-amber-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                <span className="inline-flex items-center gap-2 font-semibold text-gray-800 dark:text-gray-200"><input type="checkbox" checked={priority} onChange={(e) => setPriority(e.target.checked)} className="w-4 h-4 accent-amber-500" />Make it a priority question</span>
                <b className="text-amber-900 dark:text-amber-300">{gbp(priorityPence)}</b>
              </label>
              {priority && <p className="text-[11px] text-gray-500">Goes to the top. Refunded automatically if it isn&apos;t answered.</p>}
            </>
          ) : null}
        </form>
      ) : (
        <Link href={loginHref} className="m-3 text-center px-4 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Log in to ask a question</Link>
      )}
    </div>
  );
}
