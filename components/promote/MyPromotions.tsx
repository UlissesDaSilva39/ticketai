// "Your promotions": what the member is promoting right now, with time left, shown to them on
// their own profile and press kit. With nothing running, a small prompt to Boost.
import Link from "next/link";
import { Rocket } from "lucide-react";
import type { MyPromotion } from "@/lib/promote/server";

function left(iso: string) {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return "ending now";
  const h = Math.ceil(ms / 3600000);
  return h >= 48 ? `${Math.ceil(h / 24)} days left` : h >= 24 ? "1 day left" : `${h} hour${h === 1 ? "" : "s"} left`;
}

export default function MyPromotions({ items }: { items: MyPromotion[] }) {
  if (!items.length) {
    return (
      <section className="rounded-xl border border-dashed border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-900/10 p-4 flex flex-wrap items-center gap-3" data-testid="my-promotions-empty">
        <Rocket className="w-5 h-5 text-emerald-600" aria-hidden="true" />
        <p className="flex-1 min-w-[12rem] text-sm text-gray-700 dark:text-gray-300"><b className="text-gray-900 dark:text-white">Get seen by more of the music industry.</b> Boost your profile, a post or a track to the top of GRID, with a Promoted label. From £2.99.</p>
        <Link href="/boost" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2" data-cta="my-promotions-start">Boost something</Link>
      </section>
    );
  }
  return (
    <section className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-zinc-900 shadow-sm p-4" data-testid="my-promotions">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Rocket className="w-4 h-4 text-emerald-600" aria-hidden="true" />Your promotions</h2>
        <Link href="/boost" className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline" data-cta="my-promotions-more">Boost something else</Link>
      </div>
      <ul className="mt-2 space-y-2">
        {items.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2 text-sm" data-testid="my-promotion">
            <span className="rounded bg-emerald-600 text-white text-[10px] font-bold uppercase px-1.5 py-0.5">Promoted</span>
            <span className="text-xs text-gray-500">{p.label}</span>
            <Link href={p.href} className="flex-1 min-w-[8rem] font-semibold text-gray-900 dark:text-white truncate hover:underline">{p.title}</Link>
            <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">{left(p.endsAt)}</span>
            <Link href="/boost" className="rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-3 py-1" data-cta="my-promotions-again">Boost again</Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-gray-500">Promoted items show first in the feed, Discover, Network and search, with a Promoted label.</p>
    </section>
  );
}
