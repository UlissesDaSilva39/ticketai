"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DisputeActions({ id }: { id: string }) {
  const router = useRouter();
  const [pct, setPct] = useState("50");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function go(action: "refund" | "release" | "split") {
    const label = action === "refund" ? "refund the buyer in full" : action === "release" ? "release the payment to the seller" : `refund ${pct}% to the buyer`;
    if (!confirm(`Are you sure you want to ${label}? This can't be undone.`)) return;
    setBusy(true);
    const r = await fetch(`/api/admin/service-orders/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, percent: Number(pct), note }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg(d.error || "Failed.");
    router.refresh();
  }

  return (
    <div className="mt-3 space-y-2">
      <label htmlFor={`n-${id}`} className="sr-only">Note to both sides</label>
      <input id={`n-${id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Reason for your decision (shown to both sides)" className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm" />
      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" disabled={busy} onClick={() => go("refund")} className="px-4 py-2 rounded-full text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60">Full refund</button>
        <button type="button" disabled={busy} onClick={() => go("release")} className="px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60">Release to seller</button>
        <span className="inline-flex items-center gap-1 text-sm">Split: refund <input aria-label="Refund percent" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value.replace(/\D/g, "").slice(0, 3))} className="w-14 px-2 py-1 rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950" />%</span>
        <button type="button" disabled={busy} onClick={() => go("split")} className="px-4 py-2 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 disabled:opacity-60">Split</button>
      </div>
      {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
    </div>
  );
}
