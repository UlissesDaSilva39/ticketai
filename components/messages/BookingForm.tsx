"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { ShopItem } from "@/lib/posts/shop";
import { buyerFee, gbp } from "@/lib/services/catalog";

const input = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const label = "block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1";

/** "Send a booking offer" (your service, your price) or "Request a booking" (their service). */
export default function BookingForm({ mode, services, conversationId, otherName, onClose, onSent }: {
  mode: "offer" | "request"; services: ShopItem[]; conversationId: string; otherName: string; onClose: () => void; onSent: (m: { id: string; conversation_id: string; sender_id: string; body: string; read_at: string | null; created_at: string }) => void;
}) {
  const [listingId, setListingId] = useState(services[0]?.id ?? "");
  const [brief, setBrief] = useState("");
  const [price, setPrice] = useState(services[0]?.pricePence ? String(services[0].pricePence / 100) : "");
  const [days, setDays] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const first = otherName.split(" ")[0];
  const pence = Math.round(Number(price) * 100) || 0;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/messages/booking", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId, mode, listingId, brief, pricePounds: mode === "offer" ? price : undefined, deliveryDays: mode === "offer" && days ? days : undefined, eventDate: date || undefined }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr(d.error || "Couldn't send. Try again.");
    if (d.message) onSent(d.message);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="booking-title">
      <form onSubmit={send} className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-xl space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="booking-title" className="text-lg font-bold text-gray-900 dark:text-white">{mode === "offer" ? `Send ${first} a booking offer` : `Request a booking from ${first}`}</h2>
            <p className="text-xs text-gray-500">{mode === "offer" ? `${first} accepts and pays on GRID. You're paid when the work is approved.` : `${first} replies with a price. You pay only if you accept.`}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-800"><X className="w-4 h-4" aria-hidden="true" /></button>
        </div>
        <div>
          <label htmlFor="bk-service" className={label}>Service</label>
          <select id="bk-service" value={listingId} onChange={(e) => { setListingId(e.target.value); const s = services.find((x) => x.id === e.target.value); if (mode === "offer" && s?.pricePence) setPrice(String(s.pricePence / 100)); }} className={input}>
            {services.map((s) => <option key={s.id} value={s.id}>{s.title}{s.pricePence ? ` (from ${gbp(s.pricePence)})` : ""}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="bk-brief" className={label}>{mode === "offer" ? "What's included" : "What do you need?"}</label>
          <textarea id="bk-brief" value={brief} onChange={(e) => setBrief(e.target.value)} rows={3} maxLength={3000} className={input} placeholder={mode === "offer" ? "e.g. Vocal mix for “Lagos Lights”, 2 revisions, stems included" : "e.g. Mix the vocals on my new single, 3 stems, ready by Friday"} />
        </div>
        {mode === "offer" && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bk-price" className={label}>Price (£)</label>
              <input id="bk-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))} className={input} />
            </div>
            <div>
              <label htmlFor="bk-days" className={label}>Delivery (days)</label>
              <input id="bk-days" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} placeholder="Remote work" className={input} />
            </div>
          </div>
        )}
        <div>
          <label htmlFor="bk-date" className={label}>Event date (for gigs and in-person work)</label>
          <input id="bk-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
        </div>
        {mode === "offer" && pence >= 500 && <p className="text-xs text-gray-500">{first} pays {gbp(pence + buyerFee(pence))} including GRID&apos;s 5% booking fee. GRID&apos;s seller fee comes off your side when you&apos;re paid.</p>}
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button type="submit" disabled={busy || !listingId || brief.trim().length < 10 || (mode === "offer" && pence < 500)} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Sending…" : mode === "offer" ? "Send booking offer" : "Send booking request"}</button>
      </form>
    </div>
  );
}
