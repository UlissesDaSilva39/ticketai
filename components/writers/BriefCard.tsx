import Link from "next/link";
import { Check, Clapperboard, Clock } from "lucide-react";
import { budgetText, closesText, labelForUse } from "@/lib/writers/briefs";

export type BriefRow = { id: string; title: string; company: string | null; description: string; useType: string; budgetMin: number | null; budgetMax: number | null; genres: string[]; deadline: string | null; status: string; pitches: number; pitchedByMe: boolean; poster: { name: string } | null };

export default function BriefCard({ b, mine = false }: { b: BriefRow; mine?: boolean }) {
  const closes = closesText(b.deadline);
  return (
    <Link href={`/writers/briefs/${b.id}`} className="block rounded-xl border border-gray-100 dark:border-zinc-800 p-3 hover:border-emerald-400" data-testid="brief-card">
      <span className="flex flex-wrap items-start gap-2">
        <Clapperboard className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" aria-hidden="true" />
        <span className="flex-1 min-w-[10rem] text-sm">
          <b className="block text-gray-900 dark:text-white">{b.title}</b>
          <span className="text-xs text-gray-500">{[b.company || b.poster?.name, labelForUse(b.useType)].filter(Boolean).join(" · ")} · <b className="text-gray-800 dark:text-gray-200">{budgetText(b.budgetMin, b.budgetMax)}</b></span>
          {b.genres.length > 0 && <span className="mt-1 flex flex-wrap gap-1">{b.genres.map((g) => <span key={g} className="text-[10px] rounded-full bg-gray-100 dark:bg-zinc-800 px-2 py-0.5 text-gray-600 dark:text-gray-300">{g}</span>)}</span>}
        </span>
        <span className="text-right text-xs shrink-0">
          {b.status !== "open" ? <span className="font-semibold text-gray-500">Closed</span> : closes && <span className="font-semibold text-amber-700 inline-flex items-center gap-1"><Clock className="w-3 h-3" aria-hidden="true" />{closes}</span>}
          <span className="block text-gray-500 mt-0.5">{mine ? `${b.pitches} pitch${b.pitches === 1 ? "" : "es"}` : b.pitchedByMe ? <span className="text-emerald-700 font-semibold inline-flex items-center gap-0.5"><Check className="w-3 h-3" aria-hidden="true" />Pitched</span> : ""}</span>
        </span>
      </span>
    </Link>
  );
}
