"use client";

import Link from "next/link";
import { GraduationCap, Headphones, MessageSquare, Mic2, Radio, Users, type LucideIcon } from "lucide-react";
import RemindButton from "./RemindButton";
import type { SessionCard } from "@/lib/live/session-cards";

const ICONS: Record<string, LucideIcon> = { studio: Headphones, masterclass: GraduationCap, qa: MessageSquare, anr: Mic2, panel: Users };

/** The card under a feed post that announces a GRID Session. */
export default function SessionPostCard({ s, signedIn }: { s: SessionCard; signedIn: boolean }) {
  const Icon = ICONS[s.format] ?? Radio;
  const live = s.status === "live";
  return (
    <div className="mt-3 rounded-xl border border-gray-200 dark:border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-3">
      <Link href={`/live/${s.id}`} className="flex items-center gap-3 min-w-0 flex-1">
        <span className="w-12 h-12 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 grid place-items-center flex-none"><Icon className="w-6 h-6" aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className={`block text-[10px] font-bold uppercase tracking-wide ${live ? "text-red-600" : "text-emerald-700 dark:text-emerald-400"}`}>
            {live ? "Live now" : s.status === "ended" ? "Ended" : "GRID Session"} · {s.formatLabel}{s.when ? ` · ${s.when}` : ""}
          </span>
          <span className="block text-sm font-bold text-gray-900 dark:text-white truncate">{s.title}</span>
          {s.going > 0 && <span className="block text-xs text-gray-500">{s.going} going</span>}
        </span>
      </Link>
      {live ? (
        <Link href={`/live/${s.id}`} className="flex-none inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 rounded-full"><Radio className="w-4 h-4" aria-hidden="true" />Join now</Link>
      ) : s.status === "scheduled" ? (
        s.isHost ? <Link href={`/live/${s.id}`} className="flex-none text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Open your session</Link> : <RemindButton id={s.id} initialMine={s.mine} initialGoing={s.going} signedIn={signedIn} />
      ) : (
        <Link href={`/sessions`} className="flex-none text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">More sessions</Link>
      )}
    </div>
  );
}
