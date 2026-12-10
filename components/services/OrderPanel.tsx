"use client";
import HelpLink from "@/components/help/HelpLink";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, Lock, MessageSquareQuote, RefreshCw, Timer, X } from "lucide-react";
import MessageButton from "@/components/MessageButton";
import { BALANCE_DUE_DAYS, DEPOSIT_RATE, buyerFee, gbp, orderBuyerFee, withBuyerFee, type Addon, type Package, type Tier } from "@/lib/services/catalog";

type L = { id: string; seller_id: string; mode: "remote" | "onsite" | "both"; packages: Package[]; addons: Addon[] };
const input = "w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";
const lbl = "block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1";
const isoDay = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** Choose a package and pay securely (money held by GRID), or ask for a custom quote. */
export default function OrderPanel({ listing, sellerName, isOwner, signedIn, unavailable }: { listing: L; sellerName: string; isOwner: boolean; signedIn: boolean; unavailable: string[] }) {
  const router = useRouter();
  const [tier, setTier] = useState<Tier>(listing.packages[Math.min(1, listing.packages.length - 1)].tier);
  const [addons, setAddons] = useState<string[]>([]);
  const [kind, setKind] = useState<"remote" | "onsite">(listing.mode === "onsite" ? "onsite" : "remote");
  const [eventDate, setEventDate] = useState("");
  const [eventTime, setEventTime] = useState("");
  const [venue, setVenue] = useState("");
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [quoteOpen, setQuoteOpen] = useState(false);

  const p = listing.packages.find((x) => x.tier === tier) ?? listing.packages[0];
  const chosen = listing.addons.filter((a) => addons.includes(a.id));
  const price = p.price_pence + chosen.reduce((s, a) => s + a.price_pence, 0);
  // Every price here includes GRID's service fee, so what's shown adds up to what's paid (same rule as the server).
  const fee = orderBuyerFee(p.price_pence, chosen);
  const total = price + fee;
  const onsite = kind === "onsite";
  const days = eventDate ? Math.floor((new Date(`${eventDate}T12:00:00Z`).getTime() - Date.now()) / 86400000) : 0;
  const deposit = onsite && days > BALANCE_DUE_DAYS ? Math.round(total * DEPOSIT_RATE) : total;
  const dateTaken = !!eventDate && unavailable.includes(eventDate);
  const login = () => router.push(`/login?redirect=${encodeURIComponent(`/services/${listing.id}`)}`);

  async function checkout() {
    if (!signedIn) return login();
    setError("");
    if (onsite && (!eventDate || dateTaken)) return setError(dateTaken ? "That date isn't available. Please pick another." : "Choose your event date.");
    if (onsite && !venue.trim()) return setError("Add the venue or address.");
    if (!onsite && brief.trim().length < 10) return setError("Tell the seller what you need (at least 10 characters).");
    setBusy(true);
    const r = await fetch(`/api/services/${listing.id}/checkout`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tier, addons, kind, eventDate, eventTime, venue, brief }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.url) return void (window.location.href = d.url);
    setBusy(false);
    setError(d.error || "Couldn't start checkout.");
  }

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden">
      {listing.packages.length > 1 && (
        <div role="tablist" aria-label="Packages" className="grid border-b border-gray-200 dark:border-zinc-800" style={{ gridTemplateColumns: `repeat(${listing.packages.length}, 1fr)` }}>
          {listing.packages.map((x) => (
            <button key={x.tier} type="button" role="tab" aria-selected={tier === x.tier} onClick={() => setTier(x.tier)} className={`py-3 text-sm font-bold border-b-2 -mb-px ${tier === x.tier ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-gray-500"}`}>
              {x.tier[0].toUpperCase() + x.tier.slice(1)}
            </button>
          ))}
        </div>
      )}
      <div className="p-5 space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-bold text-gray-900 dark:text-white">{p.name}</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">{gbp(withBuyerFee(p.price_pence))}</p>
        </div>
        <p className="-mt-3 text-xs text-gray-500">incl. {gbp(buyerFee(p.price_pence))} GRID service fee · buyer protection</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
          {!onsite && <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4" aria-hidden="true" /> {p.delivery_days}-day delivery</span>}
          {!onsite && <span className="inline-flex items-center gap-1"><RefreshCw className="w-4 h-4" aria-hidden="true" /> {p.revisions} revision{p.revisions === 1 ? "" : "s"}</span>}
          {onsite && <span className="inline-flex items-center gap-1"><Timer className="w-4 h-4" aria-hidden="true" /> {p.hours} hours on site</span>}
        </div>
        {p.includes.length > 0 && (
          <ul className="space-y-1.5 text-sm">
            {p.includes.map((i) => <li key={i} className="flex gap-2 text-gray-700 dark:text-gray-300"><Check className="w-4 h-4 text-emerald-600 flex-none mt-0.5" aria-hidden="true" /> {i}</li>)}
          </ul>
        )}
        {listing.addons.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">Extras</legend>
            {listing.addons.map((a) => (
              <label key={a.id} className="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
                <span className="flex items-center gap-2"><input type="checkbox" checked={addons.includes(a.id)} onChange={(e) => setAddons((x) => (e.target.checked ? [...x, a.id] : x.filter((y) => y !== a.id)))} className="w-4 h-4 accent-emerald-600" /> {a.name}</span>
                <span className="font-semibold">+{gbp(withBuyerFee(a.price_pence))}</span>
              </label>
            ))}
          </fieldset>
        )}

        {!isOwner && (
          <div className="space-y-3 border-t border-gray-100 dark:border-zinc-800 pt-4">
            {listing.mode === "both" && (
              <div role="radiogroup" aria-label="Remote or on-site" className="grid grid-cols-2 gap-2">
                {(["remote", "onsite"] as const).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`py-2 rounded-xl text-sm font-bold border-2 ${kind === k ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300" : "border-gray-200 dark:border-zinc-700 text-gray-600 dark:text-gray-400"}`}>
                    {k === "remote" ? "Remote" : "On-site"}
                  </button>
                ))}
              </div>
            )}
            {onsite ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="ev-date" className={lbl}>Event date *</label>
                    <input id="ev-date" type="date" min={isoDay(1)} max={isoDay(730)} value={eventDate} onChange={(e) => setEventDate(e.target.value)} className={input} aria-invalid={dateTaken} />
                  </div>
                  <div>
                    <label htmlFor="ev-time" className={lbl}>Start time</label>
                    <input id="ev-time" type="time" value={eventTime} onChange={(e) => setEventTime(e.target.value)} className={input} />
                  </div>
                </div>
                {dateTaken && <p className="text-xs font-semibold text-red-600">{sellerName} isn&apos;t available that day.</p>}
                <div>
                  <label htmlFor="ev-venue" className={lbl}>Venue or address *</label>
                  <input id="ev-venue" value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={200} className={input} placeholder="e.g. The Old Mill, Bristol" />
                </div>
              </>
            ) : null}
            <div>
              <label htmlFor="ev-brief" className={lbl}>{onsite ? "Anything the seller should know" : "What do you need? *"}</label>
              <textarea id="ev-brief" value={brief} onChange={(e) => setBrief(e.target.value)} rows={3} maxLength={3000} className={input} placeholder={onsite ? "Type of event, music style, guest numbers…" : "Song details, references, deadline… You can upload files after paying."} />
            </div>
          </div>
        )}

        <div className="space-y-1 text-sm border-t border-gray-100 dark:border-zinc-800 pt-3">
          <div className="flex justify-between text-gray-600 dark:text-gray-400"><span>{p.name}{chosen.length ? ` + ${chosen.length} extra${chosen.length === 1 ? "" : "s"}` : ""}</span><span>{gbp(total)}</span></div>
          <div className="flex justify-between text-xs text-gray-500"><span>Includes GRID service fee</span><span>{gbp(fee)}</span></div>
          <div className="flex justify-between font-bold text-gray-900 dark:text-white"><span>Total</span><span>{gbp(total)}</span></div>
          {onsite && deposit < total && <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">Pay {gbp(deposit)} deposit today ({Math.round(DEPOSIT_RATE * 100)}%), the rest {BALANCE_DUE_DAYS} days before the event.</p>}
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 p-2.5 text-sm">{error}</p>}

        {isOwner ? (
          <p className="text-sm text-gray-500 text-center">This is how buyers see your packages.</p>
        ) : (
          <div className="space-y-2">
            <button type="button" onClick={checkout} disabled={busy} className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 transition-colors">
              <Lock className="w-4 h-4" aria-hidden="true" /> {busy ? "Opening secure checkout…" : onsite ? `Book for ${gbp(deposit)}${deposit < total ? " deposit" : ""}` : `Continue · ${gbp(total)}`}
            </button>
            <button type="button" onClick={() => (signedIn ? setQuoteOpen(true) : login())} className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-full font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">
              <MessageSquareQuote className="w-4 h-4" aria-hidden="true" /> Request a custom quote
            </button>
            <div className="[&_button]:w-full [&_button]:justify-center"><MessageButton otherUserId={listing.seller_id} /></div>
            <p className="text-[11px] text-gray-500 text-center">Paid by card through Stripe. GRID holds your money until you approve the work.</p>
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-1"><HelpLink id="held-payment" label="How payment works" />{onsite && <HelpLink id="deposit" label="Deposit & balance" />}{onsite && <HelpLink id="cancel" label="Cancellations" />}</div>
          </div>
        )}
      </div>
      {quoteOpen && <QuoteModal listingId={listing.id} sellerName={sellerName} onsite={listing.mode !== "remote"} onClose={() => setQuoteOpen(false)} />}
    </div>
  );
}

function QuoteModal({ listingId, sellerName, onsite, onClose }: { listingId: string; sellerName: string; onsite: boolean; onClose: () => void }) {
  const [brief, setBrief] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [hours, setHours] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ masked: boolean } | null>(null);
  const [error, setError] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await fetch("/api/services/quotes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listingId, brief, eventDate: eventDate || null, hours: hours || null }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setError(d.error || "Couldn't send.");
    setDone({ masked: !!d.masked });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="quote-title" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="bg-white dark:bg-zinc-900 w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <h2 id="quote-title" className="text-lg font-bold text-gray-900 dark:text-white">Request a custom quote from {sellerName}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-800"><X className="w-5 h-5" aria-hidden="true" /></button>
        </div>
        {done ? (
          <div role="status" className="mt-4 space-y-3">
            <p className="text-gray-700 dark:text-gray-300">Sent! You&apos;ll get a notification when {sellerName} replies with a price. Find it under <strong>Seller dashboard → Quotes</strong>.</p>
            {done.masked && <p className="text-sm rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-900 dark:text-amber-200 p-3">We hid the email or phone number in your message. Contact details are shared once you book, which keeps your payment protected.</p>}
            <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700">Done</button>
          </div>
        ) : (
          <form onSubmit={send} className="mt-4 space-y-3">
            <div>
              <label htmlFor="q-brief" className={lbl}>What do you need? *</label>
              <textarea id="q-brief" value={brief} onChange={(e) => setBrief(e.target.value)} rows={5} maxLength={3000} className={input} placeholder="Describe the job, budget and timing." />
            </div>
            {onsite && (
              <div className="grid grid-cols-2 gap-2">
                <div><label htmlFor="q-date" className={lbl}>Event date</label><input id="q-date" type="date" min={isoDay(1)} value={eventDate} onChange={(e) => setEventDate(e.target.value)} className={input} /></div>
                <div><label htmlFor="q-hours" className={lbl}>Hours</label><input id="q-hours" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))} className={input} /></div>
              </div>
            )}
            <p className="text-xs text-gray-500">For your safety, emails and phone numbers are hidden until you book.</p>
            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
            <button type="submit" disabled={busy || brief.trim().length < 10} className="w-full py-3 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">{busy ? "Sending…" : "Send request"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
