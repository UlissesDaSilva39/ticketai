"use client";

import { useState } from "react";

type QA = { q: string; a: string; next?: { label: string; href: string } | null };

/** "Ask <artist>'s AI": answers from the artist's own GRID profile and links (Pro). */
export default function LinkAsk({ username, firstName }: { username: string; firstName: string }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<QA[]>([]);
  const ideas = ["What do you charge for a booking?", "When's your next show?", "Where can I hear your music?"];

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setQ("");
    const res = await fetch(`/api/link/${encodeURIComponent(username)}/ask`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: text }) }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(false);
    setLog((l) => [...l, { q: text, a: res?.ok ? String(data.answer) : String(data?.error || "Sorry, I couldn't answer just now."), next: res?.ok ? data.next ?? null : null }]);
  };

  return (
    <section className="rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900 p-4" aria-label={`Ask ${firstName}'s AI`}>
      <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">Ask {firstName}&apos;s AI</p>
      <ul className="mt-2 space-y-2" aria-live="polite">
        {log.map((x, i) => (
          <li key={i} className="text-sm">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-white dark:bg-zinc-800 px-3 py-1.5 text-gray-900 dark:text-white">{x.q}</p>
            <p className="mt-1.5 rounded-2xl rounded-tl-sm bg-white/70 dark:bg-zinc-900 px-3 py-2 text-gray-800 dark:text-gray-200 whitespace-pre-line">{x.a}</p>
            {x.next && <a href={x.next.href} className="mt-1.5 inline-block px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white">{x.next.label} →</a>}
          </li>
        ))}
        {busy && <li className="text-xs text-gray-500" role="status">Thinking…</li>}
      </ul>
      {log.length === 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ideas.map((i) => (
            <button key={i} type="button" onClick={() => ask(i)} className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white dark:bg-zinc-800 border border-emerald-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500">{i}</button>
          ))}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void ask(q); }} className="mt-3 flex gap-2">
        <label className="flex-1 min-w-0">
          <span className="sr-only">Your question</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} placeholder={`Ask about ${firstName}…`} className="w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </label>
        <button type="submit" disabled={busy || !q.trim()} className="px-4 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50">Ask</button>
      </form>
      <p className="mt-2 text-[10px] text-gray-500">AI answers from {firstName}&apos;s GRID page. It can make mistakes; confirm details with {firstName} before booking.</p>
    </section>
  );
}
