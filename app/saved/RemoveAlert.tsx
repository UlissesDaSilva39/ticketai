"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RemoveAlert({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} onClick={async () => { setBusy(true); await fetch(`/api/marketplace/alerts/${id}`, { method: "DELETE" }).catch(() => null); router.refresh(); }} className="px-3 py-1.5 rounded-lg text-xs font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-red-400 disabled:opacity-50">
      Stop
    </button>
  );
}
