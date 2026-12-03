"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const primary = "w-full py-3 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50";
const outline = "w-full py-2.5 rounded-xl text-sm font-bold border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-50";

type Props = { id: string; sellerId: string; title: string; mine: boolean; signedIn: boolean; soldOut: boolean; delivery: boolean; collection: boolean; pricePence: number; shippingPence: number; quantity: number; status: string };

export default function GearBuyBox(p: Props) {
  const router = useRouter();
  const [method, setMethod] = useState<"delivery" | "collection">(p.delivery ? "delivery" : "collection");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const login = `/login?redirect=${encodeURIComponent(`/marketplace/gear/${p.id}`)}`;
  const total = p.pricePence + (method === "delivery" ? p.shippingPence : 0);

  const buy = async () => {
    if (!p.signedIn) return router.push(login);
    setBusy(true);
    setError("");
    const res = await fetch("/api/marketplace/gear/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listingId: p.id, method }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    if (!res?.ok || !d?.url) {
      setBusy(false);
      return setError(d?.error || "Couldn't start checkout. Please try again.");
    }
    window.location.href = d.url;
  };
  const message = async () => {
    if (!p.signedIn) return router.push(login);
    setBusy(true);
    const res = await fetch("/api/messages/start", { method: "POST", headers: { "content-type": "application/json" }, credentials: "include", body: JSON.stringify({ otherUserId: p.sellerId }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok || !d?.conversationId) return setError(d?.error || "Couldn't open the chat.");
    router.push(`/messages/${d.conversationId}?draft=${encodeURIComponent(`Hi! Is “${p.title}” still available? (GRID Marketplace)`)}`);
  };

  if (p.mine) return <SellerTools {...p} />;
  if (p.soldOut) return <p className="rounded-xl bg-gray-100 dark:bg-zinc-800 p-3 text-sm font-semibold text-gray-700 dark:text-gray-300 text-center">Sold. <Link href="/marketplace" className="text-emerald-700 underline">See more gear</Link></p>;

  return (
    <div className="space-y-3">
      {p.delivery && p.collection && (
        <fieldset className="grid grid-cols-2 gap-2 text-sm">
          <legend className="sr-only">How you&apos;ll get it</legend>
          {(["delivery", "collection"] as const).map((m) => (
            <label key={m} className={`rounded-xl border-2 p-2.5 cursor-pointer ${method === m ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
              <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} className="sr-only" />
              <span className="block font-bold text-gray-900 dark:text-white">{m === "delivery" ? "Delivery" : "Collection"}</span>
              <span className="text-xs text-gray-600 dark:text-gray-400">{m === "delivery" ? (p.shippingPence ? `+ ${gbp(p.shippingPence)}` : "Free") : "Free"}</span>
            </label>
          ))}
        </fieldset>
      )}
      <button type="button" onClick={buy} disabled={busy} className={primary}>{busy ? "Opening secure checkout…" : `Buy now · ${gbp(total)}`}</button>
      <button type="button" onClick={message} disabled={busy} className={outline}>Message the seller</button>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <p className="text-[11px] text-gray-500 text-center">Pay securely with Stripe. No extra buyer fees.</p>
    </div>
  );
}

function SellerTools(p: Props) {
  const router = useRouter();
  const [price, setPrice] = useState(String(p.pricePence / 100));
  const [qty, setQty] = useState(String(p.quantity));
  const [note, setNote] = useState("");
  const save = async (body: Record<string, unknown>, ok: string) => {
    setNote("");
    const res = await fetch(`/api/marketplace/gear/${p.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    setNote(res.ok ? ok : d.error || "Couldn't save.");
    if (res.ok) router.refresh();
  };
  const field = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-sm text-gray-900 dark:text-white";
  return (
    <div className="space-y-3 rounded-xl border border-gray-200 dark:border-zinc-800 p-3">
      <p className="text-sm font-bold text-gray-900 dark:text-white">This is your listing</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-semibold text-gray-600">Price (£)<input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={`mt-1 ${field}`} /></label>
        <label className="text-xs font-semibold text-gray-600">In stock<input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} className={`mt-1 ${field}`} /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => save({ price_pence: Math.round(Number(price) * 100), quantity: Number(qty) }, "Saved.")} className="px-3.5 py-2 rounded-xl text-sm font-bold bg-emerald-600 text-white">Save</button>
        <button type="button" onClick={() => save({ status: p.status === "active" ? "paused" : "active" }, p.status === "active" ? "Paused: hidden from buyers." : "Live again.")} className="px-3.5 py-2 rounded-xl text-sm font-bold border border-gray-300 text-gray-700 dark:text-gray-300">{p.status === "active" ? "Pause" : "Make live"}</button>
        <button type="button" onClick={() => window.confirm("Remove this listing?") && save({ status: "deleted" }, "Removed.")} className="px-3.5 py-2 rounded-xl text-sm font-bold border border-gray-300 text-gray-700 dark:text-gray-300 hover:border-red-400">Remove</button>
      </div>
      <p className="text-xs text-gray-500">Lower the price and buyers see “Price dropped”. Boost it from your <Link href="/boost" className="underline">Boost</Link> page.</p>
      {note && <p className="text-xs text-gray-700 dark:text-gray-300" role="status">{note}</p>}
    </div>
  );
}
