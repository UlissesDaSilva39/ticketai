"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { REPORT_REASONS, type ReportTarget } from "@/lib/reports/catalog";

/** "Report" with a short form. Used on profiles and gear listings (posts use their own ⋯ menu). */
export default function ReportButton({ targetType, targetId, what, className }: { targetType: ReportTarget; targetId: string; what: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const send = async () => {
    setState("sending");
    setError("");
    const res = await fetch("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType, targetId, reason, details }) }).catch(() => null);
    if (res?.ok) return setState("sent");
    setState("idle");
    setError(res?.status === 401 ? "Please log in to report." : (await res?.json().catch(() => ({})))?.error || "Couldn't send. Try again.");
  };
  const close = () => { setOpen(false); setState("idle"); setReason(""); setDetails(""); setError(""); };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className ?? "inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold text-gray-500 hover:text-red-600 dark:text-gray-400"}><Flag className="w-4 h-4" aria-hidden="true" />Report</button>
      {open && (
        <div className="fixed inset-0 z-[80] bg-black/50 grid place-items-center p-4" onClick={close}>
          <div role="dialog" aria-modal="true" aria-labelledby="rep-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 shadow-xl p-6 max-h-[90dvh] overflow-y-auto">
            {state === "sent" ? (
              <>
                <h2 id="rep-title" className="text-lg font-bold text-gray-900 dark:text-white">Thanks for telling us</h2>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">GRID&apos;s team will look at this. Reports are private: the person won&apos;t know who sent it. If you never want to hear from them, you can also block them.</p>
                <button type="button" onClick={close} className="mt-5 w-full py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white">Done</button>
              </>
            ) : (
              <>
                <h2 id="rep-title" className="text-lg font-bold text-gray-900 dark:text-white">Report {what}</h2>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">What&apos;s wrong? Reports are private.</p>
                <fieldset className="mt-3 space-y-1.5">
                  <legend className="sr-only">Reason</legend>
                  {REPORT_REASONS.map((r) => (
                    <label key={r.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm cursor-pointer ${reason === r.id ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                      <input type="radio" name="report-reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="accent-emerald-600" />{r.label}
                    </label>
                  ))}
                </fieldset>
                <label className="block mt-3 text-sm font-medium text-gray-700 dark:text-gray-300">Anything else we should know?{reason === "other" ? " (required)" : " (optional)"}
                  <textarea rows={2} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 px-3 py-2 text-sm" />
                </label>
                {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
                <div className="mt-4 flex gap-2">
                  <button type="button" onClick={close} className="flex-1 py-2.5 rounded-lg text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200">Cancel</button>
                  <button type="button" onClick={send} disabled={!reason || state === "sending"} className="flex-1 py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50">{state === "sending" ? "Sending…" : "Send report"}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
