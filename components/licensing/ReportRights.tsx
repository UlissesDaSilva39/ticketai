"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, Flag, X } from "lucide-react";
import { RIGHTS_REASONS, reasonLabel } from "@/lib/reports/catalog";

/** "Report a rights problem" on a licensed track (agreement clause 7.4). Goes to GRID's Reports queue. */
export default function ReportRights({ listingId, trackTitle, signedIn, loginHref }: { listingId: string; trackTitle: string; signedIn: boolean; loginHref: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("rights_owner");
  const [details, setDetails] = useState("");
  const [accurate, setAccurate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  async function send() {
    if (!accurate) return setErr("Please confirm the information is accurate.");
    if (details.trim().length < 10) return setErr("Tell us a little more (for example which sample, and a link to the original).");
    setBusy(true); setErr("");
    const r = await fetch("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType: "licence", targetId: listingId, reason, details }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setBusy(false);
    if (r?.ok) setDone(true);
    else setErr(d?.error || "Couldn't send the report. You can also email licensing@grid.app.");
  }
  return (
    <>
      {signedIn
        ? <button type="button" onClick={() => { setOpen(true); setDone(false); }} className="mt-3 mx-auto flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-red-600" data-testid="report-rights"><Flag className="w-3.5 h-3.5" aria-hidden="true" />Report a rights problem</button>
        : <Link href={loginHref} className="mt-3 mx-auto flex w-fit items-center gap-1 text-xs font-semibold text-gray-500 hover:text-red-600" data-testid="report-rights"><Flag className="w-3.5 h-3.5" aria-hidden="true" />Report a rights problem</Link>}
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="rights-title" onClick={(e) => e.target === e.currentTarget && setOpen(false)} data-testid="rights-dialog">
          <div className="bg-white dark:bg-zinc-900 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[calc(100vh-2rem)] overflow-y-auto text-left">
            <div className="flex items-start justify-between gap-3">
              <h2 id="rights-title" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><Flag className="w-5 h-5 text-red-600" aria-hidden="true" />Report a rights problem</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button>
            </div>
            {done ? (
              <div className="mt-4" role="status">
                <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5"><Check className="w-4 h-4" aria-hidden="true" />Thanks. GRID&apos;s team will check “{trackTitle}”.</p>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">We may pause the track while we look into it. We&apos;ll contact you if we need proof.</p>
                <button type="button" onClick={() => setOpen(false)} className="mt-4 w-full py-2.5 rounded-xl font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300">Done</button>
              </div>
            ) : (
              <>
                <p className="text-sm text-gray-500 mt-1">About “{trackTitle}”. Your name isn&apos;t shown to the artist.</p>
                <div className="mt-3 space-y-2" role="radiogroup" aria-label="What's wrong">
                  {RIGHTS_REASONS.map((r) => (
                    <label key={r} className={`flex items-center gap-2 rounded-lg border p-2.5 text-sm cursor-pointer ${reason === r ? "border-red-400 bg-red-50 dark:bg-red-950/30" : "border-gray-200 dark:border-zinc-700"}`}>
                      <input type="radio" name="rights-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-red-600" />{reasonLabel(r)}
                    </label>
                  ))}
                </div>
                <textarea value={details} onChange={(e) => setDetails(e.target.value.slice(0, 1000))} rows={3} placeholder="Tell us which part, and a link to the original or proof you own it…" className="mt-3 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-gray-900 dark:text-white" data-testid="rights-details" />
                <label className="mt-3 flex items-start gap-2.5 text-sm text-gray-700 dark:text-gray-300 cursor-pointer"><input type="checkbox" checked={accurate} onChange={(e) => setAccurate(e.target.checked)} className="mt-0.5 w-5 h-5 accent-emerald-600 flex-none" data-testid="rights-accurate" />The information is accurate. False reports can lead to account action.</label>
                {err && <p role="alert" className="mt-2 text-sm text-red-600">{err}</p>}
                <button type="button" onClick={send} disabled={busy} className="mt-4 w-full py-2.5 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60" data-testid="rights-send">{busy ? "Sending…" : "Send report"}</button>
                <p className="text-[11px] text-gray-400 text-center mt-2">Or email <a href="mailto:licensing@grid.app" className="underline">licensing@grid.app</a></p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
