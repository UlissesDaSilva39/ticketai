"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";

const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const primary = "w-full py-3 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50";
const outline = "w-full py-2.5 rounded-xl text-sm font-bold border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-50";

type MyOffer = { id: string; status: string; amount: number; counter: number | null; agreed: number | null; expires: string } | null;
type Props = { id: string; sellerId: string; title: string; mine: boolean; signedIn: boolean; soldOut: boolean; delivery: boolean; collection: boolean; pricePence: number; shippingPence: number; quantity: number; status: string; acceptsOffers: boolean; saved: boolean; myOffer: MyOffer };

export default function GearBuyBox(p: Props) {
  const router = useRouter();
  const [method, setMethod] = useState<"delivery" | "collection">(p.delivery ? "delivery" : "collection");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(p.saved);
  const [offerOpen, setOfferOpen] = useState(false);
  const [offer, setOffer] = useState("");
  const [offerMsg, setOfferMsg] = useState("");
  const [sent, setSent] = useState("");
  const login = `/login?redirect=${encodeURIComponent(`/marketplace/gear/${p.id}`)}`;
  const agreed = p.myOffer?.status === "accepted" ? p.myOffer.agreed : null;
  const total = (agreed ?? p.pricePence) + (method === "delivery" ? p.shippingPence : 0);
  const toggleSave = async () => {
    if (!p.signedIn) return router.push(login);
    const next = !saved;
    setSaved(next);
    const res = await fetch(`/api/marketplace/gear/${p.id}/save`, { method: next ? "POST" : "DELETE" }).catch(() => null);
    if (!res?.ok) setSaved(!next);
  };
  const sendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch(`/api/marketplace/gear/${p.id}/offers`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amount_pence: Math.round(Number(offer.replace(/[£,\s]/g, "")) * 100), message: offerMsg }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(d?.error || "Couldn't send your offer.");
    setSent("Offer sent. The seller has 48 hours to reply; we'll let you know.");
    setOfferOpen(false);
    router.refresh();
  };
  const offerRespond = async (action: string) => {
    if (!p.myOffer) return;
    setBusy(true);
    const res = await fetch(`/api/marketplace/offers/${p.myOffer.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.refresh();
  };

  const buy = async () => {
    if (!p.signedIn) return router.push(login);
    setBusy(true);
    setError("");
    const res = await fetch("/api/marketplace/gear/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listingId: p.id, method, offerId: agreed ? p.myOffer?.id : undefined }) }).catch(() => null);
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
      {p.myOffer && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3 text-sm text-gray-800 dark:text-gray-200" role="status">
          {p.myOffer.status === "pending" && <>Your offer of <b>{gbp(p.myOffer.amount)}</b> is with the seller.</>}
          {p.myOffer.status === "countered" && <>The seller countered at <b>{gbp(p.myOffer.counter ?? 0)}</b>.</>}
          {p.myOffer.status === "accepted" && <>Offer agreed at <b>{gbp(agreed ?? 0)}</b>. Pay by {new Date(p.myOffer.expires).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })} to secure it.</>}
          {p.myOffer.status === "countered" && (
            <div className="mt-2 flex gap-2">
              <button type="button" disabled={busy} onClick={() => offerRespond("accept_counter")} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white">Accept {gbp(p.myOffer.counter ?? 0)}</button>
              <button type="button" disabled={busy} onClick={() => offerRespond("withdraw")} className="px-3 py-1.5 rounded-lg text-xs font-bold border border-gray-300">No thanks</button>
            </div>
          )}
        </div>
      )}
      <button type="button" onClick={buy} disabled={busy} className={primary}>{busy ? "Opening secure checkout…" : agreed ? `Pay agreed price · ${gbp(total)}` : `Buy now · ${gbp(total)}`}</button>
      {p.acceptsOffers && !p.myOffer && (
        offerOpen ? (
          <form onSubmit={sendOffer} className="space-y-2 rounded-xl border border-gray-200 dark:border-zinc-700 p-3">
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400">Your offer (£)
              <input autoFocus inputMode="decimal" value={offer} onChange={(e) => setOffer(e.target.value)} placeholder={`Less than ${gbp(p.pricePence)}`} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-2 text-sm text-gray-900 dark:text-white" />
            </label>
            <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400">Message (optional)
              <input value={offerMsg} onChange={(e) => setOfferMsg(e.target.value)} maxLength={500} placeholder="e.g. Can collect this weekend" className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-2 text-sm text-gray-900 dark:text-white" />
            </label>
            <button type="submit" disabled={busy || !offer} className={primary}>Send offer</button>
            <p className="text-[11px] text-gray-500">If the seller accepts, you&apos;ll have 48 hours to pay.</p>
          </form>
        ) : (
          <button type="button" onClick={() => (p.signedIn ? setOfferOpen(true) : router.push(login))} className={outline}>Make an offer</button>
        )
      )}
      {sent && <p className="text-sm text-emerald-700 dark:text-emerald-400" role="status">{sent}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={message} disabled={busy} className="py-2.5 rounded-xl text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500">Message seller</button>
        <button type="button" onClick={toggleSave} aria-pressed={saved} className="py-2.5 rounded-xl text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 inline-flex items-center justify-center gap-1.5"><Heart className={`w-4 h-4 ${saved ? "fill-red-500 text-red-500" : ""}`} aria-hidden="true" />{saved ? "Saved" : "Save"}</button>
      </div>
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
