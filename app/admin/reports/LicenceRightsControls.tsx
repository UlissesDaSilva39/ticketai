"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PauseCircle, RotateCcw, Undo2 } from "lucide-react";

const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;

/** Extra buttons on a rights report about a licensed track: pause, restore, or remove and refund every buyer. */
export default function LicenceRightsControls({ listingId, reportId, status, activeDeals, paidPence }: { listingId: string; reportId: string; status: string; activeDeals: number; paidPence: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function act(action: "pause" | "restore" | "remove_refund") {
    setBusy(action); setMsg(null);
    const r = await fetch(`/api/admin/licensing/${listingId}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, reportId }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setBusy(""); setConfirm(false);
    if (!r?.ok) return setMsg({ ok: false, text: d?.error || "Couldn't save." });
    setMsg({ ok: true, text: action === "remove_refund" ? `Removed. ${d.refunded} buyer(s) refunded (${gbp(d.refundedPence ?? 0)})${d.failed ? `, ${d.failed} refund(s) failed: check Stripe` : ""}.` : action === "pause" ? "Paused: no new sales." : "Restored: back on sale." });
    router.refresh();
  }
  const btn = "px-3 py-1.5 rounded-lg text-sm font-bold inline-flex items-center gap-1 disabled:opacity-60";
  return (
    <div className="mt-3 rounded-xl bg-gray-50 dark:bg-zinc-800 p-3" data-testid="licence-controls">
      <p className="text-xs text-gray-600 dark:text-gray-400">Track is <b data-testid="licence-status">{status === "active" ? "on sale" : status === "paused" ? "paused" : "removed"}</b> · {activeDeals} active licence{activeDeals === 1 ? "" : "s"} · buyers paid {gbp(paidPence)}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {status === "active" && <button type="button" disabled={!!busy} onClick={() => act("pause")} className={`${btn} border border-amber-400 text-amber-800 dark:text-amber-300`}><PauseCircle className="w-4 h-4" aria-hidden="true" />Pause track</button>}
        {status === "paused" && <button type="button" disabled={!!busy} onClick={() => act("restore")} className={`${btn} border border-gray-300 dark:border-zinc-600 text-gray-700 dark:text-gray-300`}><RotateCcw className="w-4 h-4" aria-hidden="true" />Restore track</button>}
        {status !== "deleted" && (confirm ? (
          <span className="inline-flex items-center gap-2 text-sm"><span className="text-red-700 dark:text-red-400 font-semibold">Remove and refund {activeDeals} buyer{activeDeals === 1 ? "" : "s"} ({gbp(paidPence)})?</span>
            <button type="button" disabled={!!busy} onClick={() => act("remove_refund")} className={`${btn} bg-red-600 text-white`} data-testid="licence-confirm-remove">{busy ? "Refunding…" : "Yes, remove & refund"}</button>
            <button type="button" onClick={() => setConfirm(false)} className="text-xs text-gray-500">Cancel</button></span>
        ) : <button type="button" disabled={!!busy} onClick={() => setConfirm(true)} className={`${btn} bg-red-600 hover:bg-red-700 text-white`} data-testid="licence-remove"><Undo2 className="w-4 h-4" aria-hidden="true" />Remove &amp; refund {activeDeals}</button>)}
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
    </div>
  );
}
