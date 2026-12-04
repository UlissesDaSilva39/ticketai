"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Lock, ShieldCheck, Ticket } from "lucide-react";
import { gbp } from "@/lib/live/session-money";

/** Covers the video of a paid session for people without a ticket. */
export default function PaidGate({
  streamId, title, ticketPence, backstageFree, hostUsername, holders, status, scheduledFor, signedIn, onSale, replayDays,
}: {
  streamId: string; title: string; ticketPence: number; backstageFree: boolean; hostUsername: string | null; holders: number;
  status: "scheduled" | "live" | "ended"; scheduledFor: string | null; signedIn: boolean; onSale: boolean; replayDays: number | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function buy() {
    if (!signedIn) return router.push(`/login?redirect=${encodeURIComponent(`/live/${streamId}`)}`);
    setBusy(true);
    setError("");
    const r = await fetch(`/api/live/${streamId}/buy`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "ticket" }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && d.url) {
      window.location.assign(d.url); // Stripe Checkout
      return;
    }
    setBusy(false);
    setError(d.error || "Couldn't start checkout. You haven't been charged.");
  }

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-center p-6 bg-gradient-to-br from-emerald-800 to-zinc-950">
      <span className="w-14 h-14 rounded-full bg-white/15 grid place-items-center" aria-hidden="true"><Lock className="w-7 h-7" /></span>
      <p className="text-xl sm:text-2xl font-bold mt-3">{title}</p>
      {status === "scheduled" && scheduledFor && (
        <p className="text-white/80 mt-1 inline-flex items-center gap-1.5"><CalendarClock className="w-4 h-4" aria-hidden="true" />{new Date(scheduledFor).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</p>
      )}
      <p className="text-white/80 text-sm mt-1">{replayDays ? `Replay included for ${replayDays} days` : "Live only"}{holders > 0 ? ` · ${holders} ${holders === 1 ? "person has" : "people have"} a ticket` : ""}</p>
      {onSale ? (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={buy} disabled={busy} className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold bg-emerald-500 hover:bg-emerald-400 text-white disabled:opacity-60">
            <Ticket className="w-5 h-5" aria-hidden="true" />{busy ? "Opening checkout…" : `Get ticket · ${gbp(ticketPence)}`}
          </button>
          {backstageFree && hostUsername && (
            <Link href={`/backstage/${hostUsername}`} className="inline-flex items-center px-5 py-3 rounded-full font-bold bg-white/10 border border-white/30 hover:bg-white/20">Free with Backstage</Link>
          )}
        </div>
      ) : (
        <p className="mt-4 text-white/80">Tickets for this session are closed.</p>
      )}
      {error && <p role="alert" className="mt-3 text-sm bg-red-600/90 rounded-lg px-3 py-1.5">{error}</p>}
      <p className="text-xs text-white/70 mt-3 inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />Secure payment by Stripe · Full refund if the session is cancelled</p>
    </div>
  );
}
