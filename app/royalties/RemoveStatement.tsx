"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

export default function RemoveStatement({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    if (!window.confirm(`Remove “${name}” and its lines from your royalties?`)) return;
    setBusy(true);
    const res = await fetch(`/api/royalties/statements/${id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return window.alert("Couldn't remove it. Please try again.");
    router.refresh();
  };
  return (
    <button type="button" onClick={remove} disabled={busy} aria-label={`Remove ${name}`} className="w-8 h-8 rounded-lg grid place-items-center border border-gray-200 dark:border-zinc-700 text-gray-500 hover:border-red-400 hover:text-red-600 disabled:opacity-40">
      <Trash2 className="w-4 h-4" />
    </button>
  );
}
