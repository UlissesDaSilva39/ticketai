import Link from "next/link";
import { Clock, Trophy, Users } from "lucide-react";
import { gbp } from "@/lib/posts/shop";

export type ContestCard = {
  id: string; title: string; prizePence: number; runnersUp: number; fanVote: boolean; featured: boolean; closesAt: string;
  phase: string; timeLeft: string; entries: number; votes: number; host: { name: string } | null;
  track: { id: string; title: string; artistName: string; stemsPricePence: number; artistPct: number } | null;
  winner: { title: string; remixer: string; prizePence: number } | null;
};

export const prizeLine = (c: ContestCard) => [c.prizePence ? `${gbp(c.prizePence)} cash` : null, "official release on GRID", c.track ? `${100 - c.track.artistPct}% of remix sales` : null].filter(Boolean).join(" + ");
export const enterLabel = (c: ContestCard) => (c.track?.stemsPricePence ? `Get stems & enter · ${gbp(c.track.stemsPricePence)}` : "Get stems & enter");

/** The big gradient card for a featured (or the next-closing) contest. */
export function FeaturedContest({ c }: { c: ContestCard }) {
  return (
    <div className="rounded-xl overflow-hidden border border-amber-200 dark:border-amber-900" data-testid="featured-contest">
      <Link href={`/remix/contest/${c.id}`} className="block bg-gradient-to-r from-amber-400 via-orange-500 to-rose-600 text-white p-4 sm:p-5 flex items-center gap-4">
        <span className="hidden sm:grid w-16 h-16 rounded-xl bg-white/20 place-items-center shrink-0"><Trophy className="w-8 h-8" aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className="text-[10px] font-bold rounded bg-white/25 px-1.5 py-0.5">{c.featured ? "FEATURED CONTEST" : "REMIX CONTEST"}</span>
          <b className="block mt-1 text-lg leading-tight">{c.title}</b>
          <span className="block text-sm text-white/95">Winner: {prizeLine(c)}</span>
        </span>
      </Link>
      <div className="bg-white dark:bg-zinc-900 p-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-3"><b className="text-orange-700 dark:text-orange-400 flex items-center gap-1"><Clock className="w-4 h-4" aria-hidden="true" />{c.timeLeft}</b><span className="text-gray-600 dark:text-gray-400 flex items-center gap-1"><Users className="w-4 h-4" aria-hidden="true" />{c.entries} entr{c.entries === 1 ? "y" : "ies"}</span></span>
        {c.phase === "open" && c.track && <Link href={`/remix/track/${c.track.id}#get`} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-1.5">{enterLabel(c)}</Link>}
      </div>
    </div>
  );
}

export function ContestRow({ c }: { c: ContestCard }) {
  return (
    <Link href={`/remix/contest/${c.id}`} className="mt-2 flex flex-wrap justify-between gap-2 text-sm border border-gray-200 dark:border-zinc-700 rounded-xl p-3 hover:bg-gray-50 dark:hover:bg-zinc-800" data-testid="contest-row">
      <span className="min-w-0"><b className="text-gray-900 dark:text-white">{c.track?.title ?? c.title}</b> <span className="text-gray-500">· {c.host?.name ?? c.track?.artistName}</span></span>
      <span className="text-gray-600 dark:text-gray-400">{c.prizePence ? `${gbp(c.prizePence)} prize` : "Official release"} · {c.phase === "open" ? c.timeLeft : "Judging"}</span>
    </Link>
  );
}

export function WinnerRow({ c }: { c: ContestCard }) {
  if (!c.winner) return null;
  return (
    <Link href={`/remix/contest/${c.id}`} className="mt-2 flex flex-wrap justify-between gap-2 text-sm rounded-xl p-3 bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700" data-testid="winner-row">
      <span className="min-w-0"><b className="text-gray-900 dark:text-white">Winner:</b> {c.winner.title} · {c.winner.remixer}</span>
      {c.winner.prizePence > 0 && <b className="text-emerald-700 dark:text-emerald-400">{gbp(c.winner.prizePence)} won</b>}
    </Link>
  );
}
