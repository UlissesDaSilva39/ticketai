"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban } from "lucide-react";

/** "Block" on someone's profile, with a confirm step. */
export default function BlockButton({ userId, name, blocked }: { userId: string; name: string; blocked: boolean }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const act = async () => {
    setBusy(true);
    setError("");
    const res = await fetch(blocked ? `/api/blocks/${userId}` : "/api/blocks", {
      method: blocked ? "DELETE" : "POST",
      headers: { "content-type": "application/json" },
      body: blocked ? undefined : JSON.stringify({ userId }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError((await res?.json().catch(() => ({})))?.error || "Something went wrong.");
    setConfirm(false);
    router.refresh();
  };
  if (blocked) {
    return <button type="button" onClick={act} disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-emerald-600">{busy ? "…" : "Unblock"}</button>;
  }
  return (
    <>
      <button type="button" onClick={() => setConfirm(true)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold text-gray-500 hover:text-red-600 dark:text-gray-400"><Ban className="w-4 h-4" aria-hidden="true" />Block</button>
      {confirm && (
        <div className="fixed inset-0 z-[80] bg-black/50 grid place-items-center p-4" onClick={() => setConfirm(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="block-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 shadow-xl p-6">
            <h2 id="block-title" className="text-lg font-bold text-gray-900 dark:text-white">Block {name}?</h2>
            <ul className="mt-3 space-y-1.5 text-sm text-gray-600 dark:text-gray-400 list-disc pl-5">
              <li>You won&apos;t be able to message each other.</li>
              <li>They can&apos;t send you a connection request or follow you.</li>
              <li>You won&apos;t see each other&apos;s posts, and your profile is hidden from them.</li>
              <li>Any connection or follow between you is removed.</li>
              <li>They aren&apos;t told. You can unblock any time in Settings → Privacy.</li>
            </ul>
            {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setConfirm(false)} className="flex-1 py-2.5 rounded-lg text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200">Cancel</button>
              <button type="button" onClick={act} disabled={busy} className="flex-1 py-2.5 rounded-lg text-sm font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-60">{busy ? "Blocking…" : "Block"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
