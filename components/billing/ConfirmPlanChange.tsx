"use client";
import { useEffect, useState } from "react";
import { refreshMe } from "@/lib/hooks/useMe";
import { confirmCopy, PLAN_NAME, scheduledText, type PlanId, type Preview } from "@/lib/billing/plan-change";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

/** "Switch to Premium?" with the exact money: what's charged today, from when, and what you keep. */
export default function ConfirmPlanChange({ plan, onClose, onDone }: { plan: PlanId; onClose: () => void; onDone: (message: string) => void }) {
  const [p, setP] = useState<Preview | null>(null);
  const [err, setErr] = useState("");
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/billing/change-plan?plan=${plan}`, { credentials: "include" })
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .catch(() => ({ ok: false, d: {} as Record<string, string> }))
      .then(({ ok, d }) => { if (!alive) return; if (ok) setP(d as Preview); else setErr((d as { error?: string }).error || "Couldn't check the price. Try again."); });
    return () => { alive = false; };
  }, [plan]);

  async function confirm() {
    if (!p) return;
    if (p.kind === "same") return onClose();
    setBusy(true); setErr(""); setPayUrl(null);
    const r = await fetch("/api/billing/change-plan", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) { setErr(d.error || "Couldn't switch your plan. Try again."); setPayUrl(d.payUrl ?? null); return; }
    refreshMe();
    const name = PLAN_NAME[plan];
    onDone(p.kind === "trial_switch" ? `Done: you're on ${name}. Your free trial carries on until ${day(p.at)}.`
      : p.kind === "upgrade_now" ? `Done: you're on ${name}.${d.chargedPence ? ` £${(d.chargedPence / 100).toFixed(2)} was charged to your saved card.` : ""}`
      : `Done. ${scheduledText({ plan, at: p.at ?? "" })} You keep ${PLAN_NAME[p.from]} until then.`);
  }

  const c = p ? confirmCopy(p) : null;
  const accent = plan === "premium" ? "bg-amber-500 hover:bg-amber-600" : "bg-emerald-600 hover:bg-emerald-700";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="pc-title">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-6 shadow-xl">
        <h2 id="pc-title" className="text-lg font-bold text-gray-900 dark:text-white">{c ? c.title : `Switch to ${PLAN_NAME[plan]}?`}</h2>
        {!p && !err && <p className="mt-2 text-sm text-gray-500">Checking the exact price…</p>}
        {c && <ul className="mt-3 space-y-2 text-sm text-gray-700 dark:text-zinc-300">{c.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
        {p?.scheduled && p.kind !== "same" && <p className="mt-3 text-xs text-gray-500">This replaces your earlier choice: {scheduledText(p.scheduled).replace(/^You're/, "you were")}</p>}
        {p && p.kind !== "same" && <p className="mt-3 text-xs text-gray-500">Payments go through Stripe on the card you saved. You can cancel any time in Plan &amp; billing.</p>}
        {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}{payUrl && <> <a href={payUrl} className="font-bold underline">Confirm the payment</a></>}</p>}
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 rounded-lg border border-gray-300 dark:border-zinc-700 py-2 text-sm font-semibold text-gray-700 dark:text-gray-200">Cancel</button>
          <button type="button" onClick={confirm} disabled={!p || busy} className={`flex-1 rounded-lg py-2 text-sm font-semibold text-white disabled:opacity-50 ${accent}`}>{busy ? "Working…" : c?.button ?? "…"}</button>
        </div>
      </div>
    </div>
  );
}

/** Shows a downgrade that's waiting for the end of the period, with a way to keep the current plan. */
export function ScheduledPlanChange({ refreshKey = 0 }: { refreshKey?: number }) {
  const [s, setS] = useState<{ scheduled: { plan: PlanId; at: string } | null; current?: PlanId } | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let alive = true;
    fetch("/api/billing/change-plan", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => alive && setS(d));
    return () => { alive = false; };
  }, [refreshKey]);
  if (!s?.scheduled) return msg ? <p role="status" className="text-sm text-emerald-700">{msg}</p> : null;
  async function keep() {
    const r = await fetch("/api/billing/change-plan", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "keep" }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) return setMsg(d.error || "Couldn't change that. Try again.");
    setS({ scheduled: null }); setMsg(`Done: you're staying on ${s?.current ? PLAN_NAME[s.current] : "your plan"}.`); refreshMe();
  }
  return (
    <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-3 flex flex-wrap items-center gap-3 text-sm">
      <span className="flex-1 text-amber-900 dark:text-amber-200">{scheduledText(s.scheduled)} You keep {s.current ? PLAN_NAME[s.current] : "your plan"} until then.</span>
      <button onClick={keep} className="text-xs font-bold border border-amber-400 text-amber-800 dark:text-amber-200 px-3 py-1.5 rounded-full">Keep {s.current ? PLAN_NAME[s.current] : "my plan"}</button>
    </div>
  );
}
