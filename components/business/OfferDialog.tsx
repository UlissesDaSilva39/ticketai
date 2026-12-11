"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, X } from "lucide-react";
import { PAY_WINDOW_HOURS, quote, today } from "@/lib/bookings/core";
import { gbp } from "@/lib/orgs/spend";

export type OfferArtist = { id: string; name: string; avatar: string | null; sub: string };
export type OfferOrg = { id: string; name: string; city: string | null; isAdmin: boolean; limitPence: number | null };

const field = "w-full bg-gray-50 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500";
const lab = "block text-xs font-bold text-gray-500 uppercase mb-1";

/** "Send a booking offer": what you pay is shown before you send; nothing is paid unless the artist accepts. */
export default function OfferDialog({ artist, org, signedIn, prefill, onClose }: { artist: OfferArtist; org: OfferOrg | null; signedIn: boolean; prefill?: { date?: string | null; fee?: number | null; capacity?: number | null }; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({
    event_date: prefill?.date ?? "", set_start: "", set_end: "", venue: org ? [org.name, org.city].filter(Boolean).join(", ") : "",
    capacity: prefill?.capacity ? String(prefill.capacity) : "", fee: prefill?.fee ? String(Math.round(prefill.fee / 100)) : "", message: "",
  });
  const [forTeam, setForTeam] = useState(!!org);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<null | "sent" | "awaiting_approval">(null);
  const first = artist.name.split(" ")[0];
  const fee = Math.round(Number(f.fee) * 100);
  const q = fee >= 500 && f.event_date ? quote(fee, 0.1, f.event_date) : null;
  const overLimit = forTeam && org && !org.isAdmin && q && (org.limitPence === null ? false : q.total > org.limitPence);

  async function send() {
    if (!signedIn) return router.push(`/login?redirect=${encodeURIComponent("/business")}`);
    setBusy(true); setErr("");
    const r = await fetch("/api/bookings/offers", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, artistId: artist.id, orgId: forTeam && org ? org.id : null }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr(d.error || "Couldn't send the offer. Try again.");
    setDone(d.status);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="offer-h">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-lg max-h-[calc(100vh-2rem)] overflow-y-auto">
        {done ? (
          <div className="p-8 text-center">
            <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
            </div>
            <h2 id="offer-h" className="text-xl font-bold text-gray-900 dark:text-white mb-2">{done === "sent" ? "Offer sent" : "Sent to your admins"}</h2>
            <p className="text-sm text-gray-500">{done === "sent" ? `${first} has 5 days to accept, suggest another fee or decline. Nothing has been paid.` : `It's over your spending limit, so an admin approves it first. We'll send it to ${first} as soon as they do.`}</p>
            <div className="mt-5 flex justify-center gap-2">
              <Link href="/bookings" className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 rounded-lg">Track your offers</Link>
              <button onClick={onClose} className="border border-gray-300 dark:border-zinc-700 text-sm font-semibold px-4 py-2 rounded-lg">Close</button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-800/50">
              <h2 id="offer-h" className="font-bold text-gray-900 dark:text-white text-lg">Send a booking offer to {artist.name}</h2>
              <button onClick={onClose} aria-label="Close" className="text-gray-500 hover:text-gray-900 dark:hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-gray-500">{artist.sub}</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="col-span-2 sm:col-span-1"><span className={lab}>Date</span><input type="date" min={today()} value={f.event_date} onChange={(e) => setF({ ...f, event_date: e.target.value })} className={field} /></label>
                <div className="col-span-2 sm:col-span-1 grid grid-cols-2 gap-2">
                  <label><span className={lab}>Set from</span><input type="time" value={f.set_start} onChange={(e) => setF({ ...f, set_start: e.target.value })} className={field} /></label>
                  <label><span className={lab}>To</span><input type="time" value={f.set_end} onChange={(e) => setF({ ...f, set_end: e.target.value })} className={field} /></label>
                </div>
                <label className="col-span-2 sm:col-span-1"><span className={lab}>Venue</span><input value={f.venue} maxLength={140} onChange={(e) => setF({ ...f, venue: e.target.value })} placeholder="Venue, city" className={field} /></label>
                <div className="col-span-2 sm:col-span-1 grid grid-cols-2 gap-2">
                  <label><span className={lab}>Capacity</span><input inputMode="numeric" value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value.replace(/\D/g, "") })} placeholder="300" className={field} /></label>
                  <label><span className={lab}>Fee (£)</span><input inputMode="decimal" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} placeholder="400" className={field} /></label>
                </div>
              </div>
              <label className="block"><span className={lab}>Message</span><textarea rows={2} maxLength={1500} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="The night, set length, sound check, what's included…" className={field} /></label>
              {org && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={forTeam} onChange={(e) => setForTeam(e.target.checked)} className="accent-emerald-600" />Book for <b>{org.name}</b> (counts towards the team&apos;s spending)</label>
              )}
              <div className="bg-gray-50 dark:bg-zinc-800/50 rounded-lg p-4 space-y-1.5 text-sm">
                {q ? (
                  <>
                    <div className="flex justify-between text-gray-600 dark:text-gray-400"><span>Artist fee</span><span>{gbp(q.fee)}</span></div>
                    <div className="flex justify-between text-gray-600 dark:text-gray-400"><span>GRID booking fee (5%)</span><span>{gbp(q.buyerFee)}</span></div>
                    <div className="flex justify-between font-bold text-gray-900 dark:text-white pt-2 border-t border-gray-200 dark:border-zinc-700"><span>You pay in total</span><span>{gbp(q.total)}</span></div>
                    <p className="text-xs text-gray-500 pt-1">Only if {first} accepts. Then {q.deposit < q.total ? <><b>{gbp(q.deposit)} deposit</b> within {PAY_WINDOW_HOURS} hours to lock in the date, <b>{gbp(q.balance)}</b> 7 days before the gig</> : <>pay <b>{gbp(q.total)}</b> within {PAY_WINDOW_HOURS} hours</>}. GRID holds the money and pays {first} 3 days after the gig unless you report a problem.</p>
                  </>
                ) : <p className="text-xs text-gray-500">Add the date and fee (from £5) to see exactly what you&apos;ll pay.</p>}
              </div>
              {overLimit && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-900 p-3 text-xs text-amber-900 dark:text-amber-200 flex gap-2"><ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span><b>Team rule:</b> {gbp(q!.total)} is over your {gbp(org!.limitPence!)} limit, so an admin approves it first. We send the offer as soon as they do.</span></div>
              )}
              {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
              <button onClick={send} disabled={busy || !q || f.venue.trim().length < 2} className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl transition-colors">
                {busy ? "Sending…" : !signedIn ? "Log in to send" : overLimit ? "Send for approval" : "Send offer"}
              </button>
              <p className="text-center text-xs text-gray-500">Cancellation: full refund up to 7 days before the gig, 50% after.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
