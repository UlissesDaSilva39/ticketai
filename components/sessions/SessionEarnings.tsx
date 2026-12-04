"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Wallet } from "lucide-react";
import { gbp } from "@/lib/live/session-money";

type E = { tickets: { count: number; pence: number }; priority: { count: number; pence: number }; slots: { count: number; pence: number }; tipsPence: number; pending: { count: number; pence: number }; refunded: { tickets: number; priority: number; slots: number }; totalPence: number; ticketHolders: number };

/** Host only: what this session earned (after GRID's fee), paid into the GRID balance. */
export default function SessionEarnings({ streamId }: { streamId: string }) {
  const [e, setE] = useState<E | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/live/${streamId}/earnings`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setE(d))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [streamId]);
  if (!e) return null;
  const refunds = e.refunded.tickets + e.refunded.priority + e.refunded.slots;
  const cells: [string, string, string][] = [
    ["Tickets", `${e.tickets.count} ticket${e.tickets.count === 1 ? "" : "s"}`, gbp(e.tickets.pence)],
    ["Priority questions", `${e.priority.count} answered`, gbp(e.priority.pence)],
    ["Feedback slots", `${e.slots.count} played`, gbp(e.slots.pence)],
    ["Tips", "you keep 70%", gbp(e.tipsPence)],
    ["Refunded", refunds ? [e.refunded.tickets && `${e.refunded.tickets} ticket${e.refunded.tickets === 1 ? "" : "s"}`, e.refunded.priority && `${e.refunded.priority} question${e.refunded.priority === 1 ? "" : "s"}`, e.refunded.slots && `${e.refunded.slots} slot${e.refunded.slots === 1 ? "" : "s"}`].filter(Boolean).join(", ") : "nothing", "—"],
  ];
  return (
    <div>
      <p className="font-bold text-gray-900 dark:text-white mb-3">Your earnings from this session</p>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {cells.map(([a, b, c]) => (
          <div key={a} className="rounded-xl border border-gray-200 dark:border-zinc-700 p-3">
            <p className="text-xs text-gray-500">{a}</p>
            <p className="text-lg font-extrabold text-gray-900 dark:text-white">{c}</p>
            <p className="text-[11px] text-gray-500">{b}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-700 dark:text-gray-300 inline-flex items-center gap-1.5"><Coins className="w-4 h-4 text-amber-500" aria-hidden="true" />You earned <b>{gbp(e.totalPence)}</b>{e.pending.count ? ` (+${gbp(e.pending.pence)} still being settled)` : ""}</p>
        <Link href="/earnings" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200 hover:border-emerald-500"><Wallet className="w-4 h-4" aria-hidden="true" />My earnings</Link>
      </div>
      <p className="text-xs text-gray-500 mt-2">After GRID&apos;s fee: you keep 90% of tickets, 70% of priority questions and tips, 85% of feedback slots. Earnings clear into your balance after 7 days.</p>
    </div>
  );
}
