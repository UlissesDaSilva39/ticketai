"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Admin buttons on a report: Action taken / Dismiss (with a note) or Reopen. */
export default function ReportControls({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (action: string) => {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/admin/reports/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, note }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError((await res?.json().catch(() => ({})))?.error || "Couldn't save.");
    router.refresh();
  };
  if (status !== "open") return <button type="button" disabled={busy} onClick={() => send("reopen")} className="text-xs font-semibold text-gray-500 hover:text-emerald-700">Reopen</button>;
  return (
    <div className="mt-3 space-y-2">
      <label className="block"><span className="sr-only">Note</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Note (what you did or why you dismissed it)" className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-sm" />
      </label>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => send("actioned")} className="px-4 py-1.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60">Action taken</button>
        <button type="button" disabled={busy} onClick={() => send("dismissed")} className="px-4 py-1.5 rounded-lg text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200 disabled:opacity-60">Dismiss</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
