"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, CalendarDays, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { gbp } from "@/lib/services/catalog";

type Booking = {
  id: string; title: string; onsite: boolean; brief: string; eventDate: string | null; pricePence: number | null; feePence: number | null; deliveryDays: number | null; note: string | null;
  stage: "requested" | "offered" | "awaiting_payment" | "paid" | "done" | "closed"; status: string; iAm: "seller" | "buyer"; sellerName: string; buyerName: string; orderId: string | null; orderStatus: string | null;
};
const input = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const primary = "flex-1 inline-flex items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60";
const ghost = "inline-flex items-center justify-center rounded-full border border-gray-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold text-gray-700 dark:text-gray-200 hover:border-emerald-500 disabled:opacity-60";

/**
 * A booking request inside a chat. It's a GRID Services quote: the seller sets the price, the
 * buyer accepts and pays, and GRID holds the money until the work is approved.
 */
export default function BookingCard({ quoteId }: { quoteId: string }) {
  const [b, setB] = useState<Booking | null | "gone">(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [price, setPrice] = useState("");
  const [days, setDays] = useState("");
  const [venue, setVenue] = useState("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/messages/booking/${quoteId}`, { cache: "no-store" }).catch(() => null);
    if (!r) return;
    if (!r.ok) return setB("gone");
    setB(await r.json());
  }, [quoteId]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    const r = await fetch(`/api/services/quotes/${quoteId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && d.url) return window.location.assign(d.url); // Stripe Checkout (payment held by GRID)
    setBusy(false);
    if (!r?.ok) return setErr(d.error || "Something went wrong. Try again.");
    load();
  }

  if (b === null) return <div className="mt-2 h-24 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white/60 dark:bg-zinc-900/60 animate-pulse" />;
  if (b === "gone") return <p className="mt-2 rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 px-3 py-2 text-xs text-gray-500">This booking isn&apos;t available.</p>;

  const other = b.iAm === "seller" ? b.buyerName : b.sellerName;
  const tone = b.stage === "paid" || b.stage === "done" ? "border-emerald-200 bg-emerald-50 dark:bg-emerald-900/20 dark:border-emerald-900" : b.stage === "closed" ? "border-gray-200 bg-gray-50 dark:bg-zinc-900 dark:border-zinc-700" : "border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-900";
  const heading = b.stage === "requested" ? "Booking request" : b.stage === "offered" ? "Booking offer" : b.stage === "awaiting_payment" ? "Accepted · awaiting payment" : b.stage === "paid" ? "Booked · payment held by GRID" : b.stage === "done" ? "Completed" : b.status === "declined" ? "Declined" : b.status === "expired" ? "Expired" : "Closed";

  return (
    <div className={`mt-2 rounded-xl border-2 ${tone} p-3 text-left text-gray-900 dark:text-gray-100`} data-testid="booking-card" data-stage={b.stage}>
      <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300 flex items-center gap-1">
        {b.stage === "paid" || b.stage === "done" ? <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" /> : <Briefcase className="w-3 h-3" aria-hidden="true" />}
        <span className={b.stage === "paid" || b.stage === "done" ? "text-emerald-800 dark:text-emerald-300" : ""}>{heading}</span>
      </p>
      <p className="mt-1 font-bold text-sm">{b.title}</p>
      <p className="text-xs text-gray-600 dark:text-gray-300 whitespace-pre-line line-clamp-3">{b.brief}</p>

      {/* What's agreed (the terms both sides see) */}
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        {b.pricePence !== null && (
          <>
            <dt className="text-gray-500">Price</dt>
            <dd className="font-bold text-right">{gbp(b.pricePence)}{b.iAm === "buyer" && b.feePence ? <span className="font-normal text-gray-500"> + {gbp(b.feePence)} fee</span> : null}</dd>
          </>
        )}
        {b.eventDate ? (
          <>
            <dt className="text-gray-500 flex items-center gap-1"><CalendarDays className="w-3 h-3" aria-hidden="true" />Date</dt>
            <dd className="text-right">{new Date(b.eventDate).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</dd>
          </>
        ) : b.deliveryDays ? (
          <>
            <dt className="text-gray-500 flex items-center gap-1"><Clock className="w-3 h-3" aria-hidden="true" />Delivery</dt>
            <dd className="text-right">{b.deliveryDays} day{b.deliveryDays === 1 ? "" : "s"}</dd>
          </>
        ) : null}
      </dl>
      {b.note && <p className="mt-1 text-xs italic text-gray-600 dark:text-gray-300">“{b.note}”</p>}

      {/* Actions */}
      {b.stage === "requested" && b.iAm === "seller" && (
        <div className="mt-2 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">Your price (£)<input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))} className={input} placeholder="60" /></label>
            {!b.onsite && <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">Delivery (days)<input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} className={input} placeholder="5" /></label>}
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={busy || !price} onClick={() => act({ action: "offer", pricePence: Math.round(Number(price) * 100), deliveryDays: days ? Number(days) : null })} className={primary}>Send price</button>
            <button type="button" disabled={busy} onClick={() => confirm("Decline this booking request?") && act({ action: "decline" })} className={ghost}>Decline</button>
          </div>
        </div>
      )}
      {b.stage === "requested" && b.iAm === "buyer" && <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">Waiting for {other.split(" ")[0]} to send a price.</p>}
      {b.stage === "offered" && b.iAm === "buyer" && (
        <div className="mt-2 space-y-2">
          {b.onsite && <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300">Venue or address<input value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={200} className={input} placeholder="e.g. Jazz Cafe, Camden" /></label>}
          <button type="button" disabled={busy || (b.onsite && !venue.trim())} onClick={() => act({ action: "accept", venue })} className={`${primary} w-full py-2`}>{busy ? "Opening secure checkout…" : `Accept & pay securely · ${gbp((b.pricePence ?? 0) + (b.feePence ?? 0))}`}</button>
        </div>
      )}
      {b.stage === "offered" && b.iAm === "seller" && <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">Waiting for {other.split(" ")[0]} to accept. Offers last 14 days.</p>}
      {(b.stage === "awaiting_payment" || b.stage === "paid" || b.stage === "done") && b.orderId && (
        <Link href={`/services/orders/${b.orderId}`} className={`${primary} mt-2 w-full py-2`}>{b.stage === "awaiting_payment" && b.iAm === "buyer" ? "Pay to confirm the booking" : "Open the order"}</Link>
      )}
      {err && <p role="alert" className="mt-1 text-xs text-red-600">{err}</p>}
      {b.stage !== "closed" && <p className="mt-2 text-[11px] text-gray-500 flex items-start gap-1"><ShieldCheck className="w-3.5 h-3.5 flex-none text-emerald-600" aria-hidden="true" />{b.onsite ? "Payment held by GRID. The seller is paid after the event; cancellation terms from the service apply." : "Payment held by GRID until you approve the work (released automatically 3 days after delivery)."}</p>}
    </div>
  );
}
