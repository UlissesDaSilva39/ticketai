"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const field = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-sm text-gray-900 dark:text-white";
const primary = "px-3.5 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50";
const outline = "px-3.5 py-2 rounded-xl text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 disabled:opacity-50";

export default function OrderActions({ id, role, can, otherId }: { id: string; role: "buyer" | "seller"; can: Record<string, boolean>; otherId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<"ship" | "report" | null>(null);
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const act = async (action: string, extra: Record<string, string> = {}, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/marketplace/gear/orders/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...extra }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(d?.error || "Couldn't save. Please try again.");
    setOpen(null);
    router.refresh();
  };
  const message = async () => {
    const res = await fetch("/api/messages/start", { method: "POST", headers: { "content-type": "application/json" }, credentials: "include", body: JSON.stringify({ otherUserId: otherId }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    if (d?.conversationId) router.push(`/messages/${d.conversationId}`);
  };
  const any = Object.values(can).some(Boolean);
  return (
    <div className="mt-3 border-t border-gray-100 dark:border-zinc-800 pt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {role === "seller" && can.ship && <button type="button" onClick={() => setOpen(open === "ship" ? null : "ship")} className={primary}>Mark as sent</button>}
        {role === "seller" && can.collected && <button type="button" disabled={busy} onClick={() => act("collected", {}, "Has the buyer collected it?")} className={primary}>Buyer has collected it</button>}
        {role === "buyer" && can.received && <button type="button" disabled={busy} onClick={() => act("received", {}, "Confirm you have it and it's as described? This releases the payment to the seller.")} className={primary}>I have it: all good</button>}
        {role === "buyer" && can.report && <button type="button" onClick={() => setOpen(open === "report" ? null : "report")} className={outline}>Report a problem</button>}
        {role === "buyer" && can.cancel && <button type="button" disabled={busy} onClick={() => act("cancel", {}, "It hasn't been sent in 7 days. Cancel and get a full refund?")} className={outline}>Cancel and refund</button>}
        <button type="button" onClick={message} className={outline}>Message the {role === "buyer" ? "seller" : "buyer"}</button>
      </div>
      {open === "ship" && (
        <form onSubmit={(e) => { e.preventDefault(); void act("ship", { carrier, tracking }); }} className="grid sm:grid-cols-[1fr_1.4fr_auto] gap-2">
          <label><span className="sr-only">Courier</span><input value={carrier} onChange={(e) => setCarrier(e.target.value)} maxLength={60} placeholder="Courier, e.g. Royal Mail" className={field} /></label>
          <label><span className="sr-only">Tracking number</span><input value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={120} placeholder="Tracking number" className={field} /></label>
          <button type="submit" disabled={busy} className={primary}>Save</button>
        </form>
      )}
      {open === "report" && (
        <form onSubmit={(e) => { e.preventDefault(); void act("report", { problem }); }} className="space-y-2">
          <label className="block text-xs font-semibold text-gray-600">What&apos;s wrong?<textarea value={problem} onChange={(e) => setProblem(e.target.value)} rows={3} maxLength={2000} placeholder="e.g. It arrived damaged / it isn't as described / it never arrived" className={`mt-1 ${field}`} /></label>
          <button type="submit" disabled={busy} className={primary}>Send to GRID</button>
          <p className="text-xs text-gray-500">The payment stays on hold while GRID reviews it. Message the seller too, many problems are sorted quickly.</p>
        </form>
      )}
      {!any && role === "seller" && <p className="text-xs text-gray-500">Nothing to do right now.</p>}
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
    </div>
  );
}
