"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function GearOrderAdmin({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const act = async (action: "release" | "refund") => {
    if (!window.confirm(action === "refund" ? "Refund the buyer in full?" : "Release the payment to the seller?")) return;
    setBusy(true);
    const res = await fetch(`/api/admin/gear-orders/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return window.alert(d.error || "Couldn't save.");
    router.refresh();
  };
  return (
    <div className="mt-3 flex gap-2">
      <button type="button" disabled={busy} onClick={() => act("release")} className="px-3.5 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50">Release to seller</button>
      <button type="button" disabled={busy} onClick={() => act("refund")} className="px-3.5 py-2 rounded-xl text-sm font-bold border border-gray-300 text-gray-700 hover:border-red-400 disabled:opacity-50">Refund buyer</button>
    </div>
  );
}
