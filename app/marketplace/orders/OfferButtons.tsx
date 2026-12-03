"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const primary = "px-3.5 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50";
const outline = "px-3.5 py-2 rounded-xl text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 disabled:opacity-50";

export default function OfferButtons({ id, listingId, role, can, amount, asking }: { id: string; listingId: string; role: "buyer" | "seller"; can: Record<string, boolean>; amount: number; asking: number }) {
  const router = useRouter();
  const [counterOpen, setCounterOpen] = useState(false);
  const [counter, setCounter] = useState(String(Math.round((amount + asking) / 200)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/marketplace/offers/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...extra }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(d?.error || "Couldn't save.");
    router.refresh();
  };
  if (!Object.values(can).some(Boolean)) return null;
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap gap-2">
        {role === "seller" && can.accept && <button type="button" disabled={busy} onClick={() => act("accept")} className={primary}>Accept</button>}
        {role === "seller" && can.counter && <button type="button" onClick={() => setCounterOpen(!counterOpen)} className={outline}>Counter</button>}
        {role === "seller" && can.decline && <button type="button" disabled={busy} onClick={() => act("decline")} className={outline}>Decline</button>}
        {role === "buyer" && can.accept_counter && <button type="button" disabled={busy} onClick={() => act("accept_counter")} className={primary}>Accept counter-offer</button>}
        {role === "buyer" && can.pay && <Link href={`/marketplace/gear/${listingId}`} className={primary}>Pay the agreed price</Link>}
        {role === "buyer" && can.withdraw && <button type="button" disabled={busy} onClick={() => act("withdraw")} className={outline}>Withdraw</button>}
      </div>
      {counterOpen && (
        <form onSubmit={(e) => { e.preventDefault(); void act("counter", { counter_pence: Math.round(Number(counter) * 100) }); }} className="flex gap-2 items-end">
          <label className="text-xs font-semibold text-gray-600">Your counter (£)<input inputMode="decimal" value={counter} onChange={(e) => setCounter(e.target.value)} className="mt-1 block w-32 rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-sm" /></label>
          <button type="submit" disabled={busy} className={primary}>Send counter</button>
        </form>
      )}
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
    </div>
  );
}
