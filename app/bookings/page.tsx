"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Clock, Lock, MapPin, Sparkles } from "lucide-react";
import { gbp } from "@/lib/orgs/spend";
import { PAY_WINDOW_HOURS, niceDate } from "@/lib/bookings/core";

type Q = { fee: number; buyerFee: number; total: number; deposit: number; balance: number; sellerFee: number; artistGets: number };
type V = {
  id: string; status: string; label: string; event_date: string; set_start: string | null; set_end: string | null; venue: string; capacity: number | null; fee_pence: number; message: string | null;
  counter_fee_pence: number | null; counter_note: string | null; decline_note: string | null; expires_at: string | null; created_at: string; sender_id: string; artist_id: string;
  artist: { id: string; name: string; username: string | null; avatar: string | null }; sender: { id: string; name: string; org: string | null };
  quote: Q; counterQuote: Q | null; order: { id: string; status: string; total: number; deposit: number; paid: number } | null; steps: { label: string; done: boolean }[]; can: string[];
};
type Data = { me: string; received: V[]; sent: V[]; team: V[] };
const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const TONE: Record<string, string> = { accepted: "bg-emerald-100 text-emerald-800", sent: "bg-amber-100 text-amber-800", countered: "bg-sky-100 text-sky-800", awaiting_approval: "bg-amber-100 text-amber-800" };
const left = (iso: string | null) => { if (!iso) return ""; const h = Math.round((Date.parse(iso) - Date.now()) / 36e5); return h <= 0 ? "" : h < 48 ? `${h} hours left to answer` : `${Math.round(h / 24)} days left to answer`; };

function OfferCard({ o, side, focus, act }: { o: V; side: "artist" | "business"; focus: boolean; act: (o: V, action: string, extra?: Record<string, unknown>) => Promise<string | null> }) {
  const [counter, setCounter] = useState(false);
  const [fee, setFee] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const first = o.artist.name.split(" ")[0];
  const go = async (a: string, extra?: Record<string, unknown>) => { setBusy(a); setErr(""); const e = await act(o, a, extra); setBusy(null); if (e) setErr(e); };
  const times = o.set_start ? ` · ${o.set_start}${o.set_end ? `–${o.set_end}` : ""}` : "";
  return (
    <li id={`offer-${o.id}`} className={`${card} p-5 ${focus ? "ring-2 ring-emerald-500" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">{side === "artist" ? `Booking offer · ${o.sender.org ?? o.sender.name}` : `To ${o.artist.name}${o.sender.org ? ` · for ${o.sender.org}` : ""}`}</p>
          <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">{niceDate(o.event_date)}{times}</p>
          <p className="text-sm text-gray-600 dark:text-gray-400 flex items-center gap-1"><MapPin className="w-4 h-4" aria-hidden="true" />{o.venue}{o.capacity ? ` · ${o.capacity} cap` : ""}</p>
        </div>
        <span className={`text-xs font-bold px-2 py-1 rounded ${TONE[o.status] ?? "bg-gray-100 text-gray-700"}`}>{o.label}</span>
      </div>
      {o.message && <p className="text-sm text-gray-700 dark:text-gray-300 mt-2">“{o.message}”</p>}
      {side === "artist" ? (
        <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-lg p-3 mt-3 space-y-1 text-sm">
          <div className="flex justify-between text-gray-700 dark:text-gray-300"><span>Fee offered</span><span>{gbp(o.quote.fee)}</span></div>
          <div className="flex justify-between text-gray-700 dark:text-gray-300"><span>GRID fee</span><span>−{gbp(o.quote.sellerFee)}</span></div>
          <div className="flex justify-between font-bold pt-1 border-t border-emerald-200 dark:border-emerald-800"><span>You get</span><span>{gbp(o.quote.artistGets)}</span></div>
        </div>
      ) : (
        <p className="text-sm text-gray-700 dark:text-gray-300 mt-2">Fee {gbp(o.fee_pence)} · you pay {gbp(o.quote.total)} with GRID&apos;s 5% booking fee</p>
      )}
      {o.status === "countered" && o.counter_fee_pence && (
        <p className="mt-2 text-sm rounded-lg bg-sky-50 dark:bg-sky-900/20 p-3 text-sky-900 dark:text-sky-200"><b>{side === "artist" ? "You suggested" : `${first} suggested`} {gbp(o.counter_fee_pence)}</b>{o.counter_note ? `: “${o.counter_note}”` : ""}{side === "business" && o.counterQuote ? ` · you'd pay ${gbp(o.counterQuote.total)}` : ""}</p>
      )}
      {o.decline_note && o.status === "declined" && <p className="mt-2 text-sm text-gray-600">“{o.decline_note}”</p>}
      {side === "business" && (
        <ol className="mt-4 flex items-start gap-1" aria-label="Booking progress">
          {o.steps.map((s, i) => (
            <li key={s.label} className="flex-1 text-center min-w-0">
              <span className={`mx-auto w-7 h-7 rounded-full grid place-items-center text-xs font-bold ${s.done ? "bg-emerald-600 text-white" : "bg-gray-200 dark:bg-zinc-700 text-gray-500"}`}>{s.done ? <Check className="w-4 h-4" aria-label="done" /> : i + 1}</span>
              <span className="block text-[11px] mt-1 text-gray-700 dark:text-gray-300 leading-tight">{s.label}</span>
            </li>
          ))}
        </ol>
      )}
      {o.can.includes("pay") && o.order && (
        <div className="mt-4 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-3 flex flex-wrap items-center gap-3">
          <span className="flex-1 text-sm"><b>{first} accepted {gbp(o.fee_pence)}.</b> Pay {o.order.deposit < o.order.total ? `the ${gbp(o.order.deposit)} deposit` : gbp(o.order.total)} within {PAY_WINDOW_HOURS} hours to lock in the date.</span>
          <button onClick={() => go("pay")} disabled={!!busy} className="text-sm font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg inline-flex items-center gap-1"><Lock className="w-4 h-4" aria-hidden="true" />{busy === "pay" ? "Opening…" : `Pay ${gbp(o.order.deposit < o.order.total ? o.order.deposit : o.order.total)}`}</button>
        </div>
      )}
      {o.order && o.order.status !== "pending_payment" && <p className="mt-3 text-sm"><Link href={`/services/orders/${o.order.id}`} className="font-semibold text-emerald-700 hover:underline">{o.order.status === "cancelled" ? "Booking released (not paid in time)" : "Open the booking: payments, messages and gig day"} →</Link></p>}
      {(o.can.includes("accept") || o.can.includes("accept_counter")) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {o.can.includes("accept") && <button onClick={() => go("accept")} disabled={!!busy} className="flex-1 min-w-28 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold py-2 rounded-lg">{busy === "accept" ? "Accepting…" : "Accept"}</button>}
          {o.can.includes("counter") && <button onClick={() => setCounter(!counter)} disabled={!!busy} className="flex-1 min-w-28 border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-sm font-bold py-2 rounded-lg">Suggest another fee</button>}
          {o.can.includes("decline") && <button onClick={() => go("decline", { note })} disabled={!!busy} className="flex-1 min-w-28 border border-gray-300 dark:border-zinc-700 text-sm font-bold py-2 rounded-lg">Decline</button>}
          {o.can.includes("accept_counter") && <button onClick={() => go("accept_counter")} disabled={!!busy} className="flex-1 min-w-28 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold py-2 rounded-lg">Accept {gbp(o.counter_fee_pence ?? 0)}</button>}
          {o.can.includes("decline_counter") && <button onClick={() => go("decline_counter")} disabled={!!busy} className="flex-1 min-w-28 border border-gray-300 dark:border-zinc-700 text-sm font-bold py-2 rounded-lg">No thanks</button>}
        </div>
      )}
      {counter && (
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); go("counter", { fee, note }); }}>
          <input aria-label="Your fee in pounds" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="Your fee (£)" className="w-32 bg-gray-50 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-sm" />
          <input aria-label="Note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why (optional), e.g. travel from Leeds" className="flex-1 min-w-40 bg-gray-50 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-sm" />
          <button type="submit" disabled={!!busy || !fee} className="bg-emerald-600 disabled:opacity-50 text-white text-sm font-bold px-4 rounded-lg">Send</button>
        </form>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-500">
        {(o.status === "sent" || o.status === "countered") && left(o.expires_at) && <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" aria-hidden="true" />{left(o.expires_at)}</span>}
        {side === "artist" && o.status === "sent" && <span>The money is paid to GRID before the gig, so you know it&apos;s there. You&apos;re paid 3 days after the gig.</span>}
        {o.can.includes("withdraw") && <button onClick={() => go("withdraw")} disabled={!!busy} className="font-semibold text-gray-600 hover:text-red-600 underline">Withdraw offer</button>}
      </div>
      {err && <p role="alert" className="text-sm text-red-600 mt-2">{err}</p>}
    </li>
  );
}

function Bookings() {
  const sp = useSearchParams();
  const focus = sp.get("offer");
  const [d, setD] = useState<Data | null>(null);
  const [tab, setTab] = useState<"received" | "sent" | "team" | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch("/api/bookings/offers", { credentials: "include" }).catch(() => null);
    if (r?.status === 401) return setSignedOut(true);
    setD(r?.ok ? await r.json() : { me: "", received: [], sent: [], team: [] });
  }, []);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { if (d && focus) document.getElementById(`offer-${focus}`)?.scrollIntoView({ block: "center" }); }, [d, focus]);

  async function act(o: V, action: string, extra?: Record<string, unknown>) {
    const r = await fetch(`/api/bookings/offers/${o.id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) return (j.error as string) || "Couldn't reach the server. Try again.";
    if (j.url) { window.location.assign(j.url); return null; }
    await load();
    return null;
  }

  if (signedOut) return <div className={`${card} p-8 text-center`}><p className="font-bold">Log in to see your booking offers.</p><Link href="/login?redirect=/bookings" className="mt-3 inline-block text-sm font-bold bg-emerald-600 text-white px-4 py-2 rounded-full">Log in</Link></div>;
  if (!d) return <p className="text-sm text-gray-500">Loading…</p>;
  const inFocus = focus ? (d.received.some((o) => o.id === focus) ? "received" : d.sent.some((o) => o.id === focus) ? "sent" : d.team.some((o) => o.id === focus) ? "team" : null) : null;
  const current = tab ?? inFocus ?? (d.received.some((o) => o.can.length) || (!d.sent.length && d.received.length) ? "received" : "sent");
  const list = current === "received" ? d.received : current === "sent" ? d.sent : d.team;
  const waiting = d.received.filter((o) => o.can.includes("accept")).length;
  const tabs: [typeof current, string][] = [["received", `Offers to you${waiting ? ` (${waiting})` : ""}`], ["sent", "Offers you sent"], ...(d.team.length ? [["team", "Your team's offers"]] as [typeof current, string][] : [])];
  return (
    <>
      <nav aria-label="Booking offers" className="flex gap-2 overflow-x-auto border-b border-gray-200 dark:border-zinc-800">
        {tabs.map(([id, label]) => <button key={id} onClick={() => setTab(id)} aria-current={current === id ? "page" : undefined} className={`px-4 py-2 -mb-px text-sm font-semibold border-b-2 whitespace-nowrap ${current === id ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-gray-600 dark:text-gray-400"}`}>{label}</button>)}
      </nav>
      {list.length === 0 ? (
        <div className={`${card} p-6 text-sm text-gray-600 dark:text-gray-400`}>
          {current === "received" ? <>No booking offers yet. Businesses find artists through Talent Discovery: a complete profile, EPK and a service with a price help you show up. <Link href="/services/new" className="font-semibold text-emerald-700 hover:underline">Create a service</Link></> :
            <>You haven&apos;t sent any offers yet. <Link href="/business#ai" className="font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" aria-hidden="true" />Find talent with AI</Link></>}
        </div>
      ) : <ul className="space-y-3">{list.map((o) => <OfferCard key={o.id} o={o} side={current === "received" ? "artist" : "business"} focus={o.id === focus} act={act} />)}</ul>}
    </>
  );
}

export default function BookingsPage() {
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-3xl px-4 py-6 space-y-4">
        <div>
          <h1 className="font-bold text-gray-900 dark:text-white text-2xl">Booking offers</h1>
          <p className="text-sm text-gray-500 mt-1">Offers between businesses and artists. When an offer is accepted, the business pays GRID, and the artist is paid 3 days after the gig.</p>
        </div>
        <Suspense fallback={<p className="text-sm text-gray-500">Loading…</p>}><Bookings /></Suspense>
      </div>
    </div>
  );
}
