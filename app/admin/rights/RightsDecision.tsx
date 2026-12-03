"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Admin buttons: Verify / Not verified (with a note), or Uphold this claim in a dispute. */
export default function RightsDecision({ kind, id, mode }: { kind: string; id: string; mode: "pending" | "disputed" }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (action: string) => {
    setBusy(true); setError("");
    const res = await fetch(`/api/admin/rights/${kind}/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, note }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError((await res?.json().catch(() => ({})))?.error || "Couldn't save.");
    router.refresh();
  };
  return (
    <div className="mt-3 space-y-2">
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder={mode === "pending" ? "Note to the member (needed if not verifying)" : "Why this claim is upheld"} aria-label="Note" className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-sm" />
      <div className="flex gap-2">
        {mode === "pending" ? (
          <>
            <button type="button" disabled={busy} onClick={() => send("verify")} className="px-4 py-1.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60">Verify</button>
            <button type="button" disabled={busy} onClick={() => send("reject")} className="px-4 py-1.5 rounded-lg text-sm font-bold border border-gray-300 dark:border-zinc-700 disabled:opacity-60">Not verified</button>
          </>
        ) : (
          <button type="button" disabled={busy} onClick={() => send("uphold")} className="px-4 py-1.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60">Uphold this claim</button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
