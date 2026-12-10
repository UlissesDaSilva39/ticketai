"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Loader2, Sparkles } from "lucide-react";
import { TEMPLATES, caseRef } from "@/lib/problems/core";

type Suggestion = { suggested: "refund_full" | "refund_partial" | "release" | "need_more_info"; partial_pence: number | null; key_points: string[]; draft_reason: string };
const LABEL: Record<string, string> = { refund_full: "Full refund", refund_partial: "Partial refund", release: "Release to seller", need_more_info: "Ask for more information" };
const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;

/** GRID team: AI suggestion, reply templates, a message to both sides, and the decision (a person always decides). */
export default function DecidePanel({ caseNo, amountPence, open }: { caseNo: number; amountPence: number; open: boolean }) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<"refund_full" | "refund_partial" | "release" | null>(null);
  const [pounds, setPounds] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [sug, setSug] = useState<Suggestion | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const url = `/api/admin/problems/${caseRef(caseNo)}`;

  async function post(action: string, body: Record<string, unknown>) {
    setErr(null); setNote(null); setBusy(action);
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action, ...body }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(null);
    if (!r?.ok) { setErr(j?.error || "Something went wrong."); return null; }
    return j;
  }
  async function getSuggestion() {
    const j = await post("suggest", {});
    if (j?.suggestion) {
      const s = j.suggestion as Suggestion;
      setSug(s);
      if (s.suggested !== "need_more_info") setOutcome(s.suggested);
      if (s.partial_pence) setPounds((s.partial_pence / 100).toFixed(2));
      if (!reason) setReason(s.draft_reason);
    }
  }
  async function send() {
    if (await post("message", { body: msg })) { setMsg(""); setNote("Message sent to both sides."); router.refresh(); }
  }
  async function confirm() {
    if (!outcome) return setErr("Choose a decision.");
    if (await post("decide", { outcome, reason, pence: outcome === "refund_partial" ? Math.round(Number(pounds) * 100) : undefined })) { setNote("Decision saved. Both sides have been told."); router.refresh(); }
  }

  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs font-bold ${on ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300" : "border-gray-300 dark:border-zinc-700"}`;
  const area = "mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm";
  return (
    <div className="space-y-4">
      <aside className="rounded-xl border border-violet-200 dark:border-violet-900 bg-violet-50 dark:bg-violet-950/30 p-4 text-sm text-violet-950 dark:text-violet-100">
        <p className="font-bold flex items-center gap-1.5"><Sparkles className="w-4 h-4" aria-hidden="true" />AI suggestion</p>
        {sug ? (
          <div data-testid="ai-suggestion">
            <p className="mt-2"><b>Suggested: {LABEL[sug.suggested]}{sug.partial_pence ? ` (${gbp(sug.partial_pence)})` : ""}.</b></p>
            <ul className="mt-1 list-disc pl-4 space-y-1 text-[13px]">{sug.key_points.map((k) => <li key={k}>{k}</li>)}</ul>
          </div>
        ) : <button type="button" onClick={getSuggestion} disabled={!!busy} className="mt-2 rounded-full bg-violet-700 text-white px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60">{busy === "suggest" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Suggest an outcome</button>}
        <p className="mt-3 text-[11px] flex items-start gap-1"><Bot className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />Only a suggestion. A person checks the evidence and makes the decision.</p>
      </aside>

      <div className="rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-sm">
        <p className="font-bold text-gray-900 dark:text-white">Message both sides</p>
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">{TEMPLATES.map((t) => <button key={t.id} type="button" onClick={() => setMsg(t.text)} className="rounded-full bg-gray-100 dark:bg-zinc-800 px-2.5 py-1 hover:bg-gray-200">{t.label}</button>)}</div>
        <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} aria-label="Message to both sides" className={area} />
        <button type="button" onClick={send} disabled={!!busy || msg.trim().length < 2} className="mt-2 rounded-full border border-gray-300 dark:border-zinc-700 px-4 py-2 font-bold disabled:opacity-60 inline-flex items-center gap-1.5">{busy === "message" && <Loader2 className="w-4 h-4 animate-spin" />}Send message</button>
      </div>

      {open && (
        <div className="rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-sm" data-testid="decide">
          <p className="font-bold text-gray-900 dark:text-white">Decision</p>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Decision">
            {(["refund_full", "refund_partial", "release"] as const).map((o) => <button key={o} type="button" role="radio" aria-checked={outcome === o} onClick={() => setOutcome(o)} className={chip(outcome === o)}>{o === "refund_full" ? `Full refund (${gbp(amountPence)})` : LABEL[o]}</button>)}
          </div>
          {outcome === "refund_partial" && <label className="mt-2 block font-bold">Refund amount (£)<input inputMode="decimal" value={pounds} onChange={(e) => setPounds(e.target.value.replace(/[^0-9.]/g, ""))} className="mt-1 block w-40 rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-normal" /></label>}
          <label className="mt-2 block font-bold">Reason (sent to both)<textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={`${area} font-normal`} /></label>
          <button type="button" onClick={confirm} disabled={!!busy} className="mt-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 inline-flex items-center gap-1.5 disabled:opacity-60">{busy === "decide" && <Loader2 className="w-4 h-4 animate-spin" />}Confirm decision</button>
          <p className="mt-1 text-[11px] text-gray-500">Refunds go back to the buyer&apos;s card through Stripe. Everything is recorded in the audit log.</p>
        </div>
      )}
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      {note && <p role="status" className="text-sm text-emerald-700">{note}</p>}
    </div>
  );
}
