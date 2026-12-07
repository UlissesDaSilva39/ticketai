"use client";

import { useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/** "Delete my account": shows what must be finished first, then asks the member to type DELETE. */
export default function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [blockers, setBlockers] = useState<string[] | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function start() {
    setOpen(true); setErr("");
    const r = await fetch("/api/me/delete", { cache: "no-store" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBlockers(Array.isArray(j.blockers) ? j.blockers : []);
  }
  async function go() {
    setBusy(true); setErr("");
    const r = await fetch("/api/me/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: typed }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) { await createClient().auth.signOut().catch(() => undefined); window.location.href = "/?account=deleted"; return; }
    setBusy(false);
    if (Array.isArray(j.blockers)) setBlockers(j.blockers);
    setErr(j.error || "Couldn't delete your account. Nothing was changed.");
  }
  if (!open) return <button type="button" onClick={start} className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold border border-red-600 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20" data-testid="delete-start"><Trash2 className="w-4 h-4" aria-hidden="true" />Delete my account</button>;
  return (
    <div className="mt-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-900/10 p-4" data-testid="delete-panel">
      {blockers === null ? <p className="text-sm text-gray-600">Checking your account…</p> : blockers.length > 0 ? (
        <>
          <p className="font-bold text-gray-900 dark:text-white flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />Finish these first, so you don&apos;t lose money:</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1" data-testid="delete-blockers">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>
        </>
      ) : (
        <>
          <p className="font-bold text-gray-900 dark:text-white">This can&apos;t be undone.</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1">
            <li>Your profile, posts, links, listings and connections are removed.</li>
            <li>Payment and licence records the law says we must keep (6 years) stay, without your name.</li>
            <li>Tip: <a href="/api/me/export" className="underline">download your data</a> first.</li>
          </ul>
          <label className="mt-3 block text-sm font-semibold text-gray-900 dark:text-white">Type <b>DELETE</b> to confirm
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="mt-1 w-full max-w-xs rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm" data-testid="delete-confirm" />
          </label>
          <button type="button" disabled={busy || typed !== "DELETE"} onClick={go} className="mt-3 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50" data-testid="delete-go"><Trash2 className="w-4 h-4" aria-hidden="true" />{busy ? "Deleting…" : "Delete my account forever"}</button>
        </>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
      <button type="button" onClick={() => setOpen(false)} className="mt-3 ml-3 text-sm font-semibold text-gray-600 hover:underline">Cancel</button>
    </div>
  );
}
