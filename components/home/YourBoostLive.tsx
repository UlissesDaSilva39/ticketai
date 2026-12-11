"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Clock, Eye, Heart, MessageCircle, MousePointerClick, Rocket, ShoppingBag, UserPlus } from "lucide-react";
import { timeLeft } from "@/lib/posts/reposts";

type Live = { title: string; label: string; href: string; endsAt: string; image: string | null; stats: { label: string; value: number }[]; premium: boolean; extendHref: string; more: number };
const ICON: Record<string, typeof Eye> = { "saw it": Eye, clicked: MousePointerClick, likes: Heart, replies: MessageCircle, "new followers": UserPlus };

/** For members with a boost running now: what it's done so far, time left, and a way to keep it on top. Hidden otherwise. */
export default function YourBoostLive() {
  const [live, setLive] = useState<Live | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/promote/live", { cache: "no-store", credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && setLive(d?.live ?? null))
        .catch(() => undefined);
    load();
    window.addEventListener("grid:boosted", load);
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("grid:boosted", load);
    };
  }, []);
  if (!live) return null;
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-xl border border-emerald-300 dark:border-emerald-800 shadow-sm p-4" data-testid="your-boost-live">
      <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
        <Rocket className="w-3.5 h-3.5" aria-hidden="true" /> Your boost is live
      </p>
      <Link href={live.href} className="flex gap-3 mt-2 group">
        {live.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={live.image} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
        ) : (
          <span className="w-14 h-14 rounded-lg shrink-0 grid place-items-center bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400" aria-hidden="true"><Rocket className="w-5 h-5" /></span>
        )}
        <span className="min-w-0">
          <span className="block text-sm font-bold text-gray-900 dark:text-white truncate group-hover:underline">{live.title}</span>
          <span className="block text-xs text-gray-500 flex items-center gap-1"><Clock className="w-3 h-3" aria-hidden="true" />{timeLeft(live.endsAt, now)} · top of Home</span>
        </span>
      </Link>
      {live.stats.length > 0 && (
        <div className={`grid gap-2 mt-3 text-center ${live.stats.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
          {live.stats.slice(0, 3).map((s) => {
            const I = ICON[s.label] ?? ShoppingBag;
            return (
              <div key={s.label} className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-2">
                <I className="w-3.5 h-3.5 mx-auto text-emerald-600" aria-hidden="true" />
                <p className="font-bold text-sm text-gray-900 dark:text-white">{s.value.toLocaleString("en-GB")}</p>
                <p className="text-[10px] text-gray-500">{s.label}</p>
              </div>
            );
          })}
        </div>
      )}
      {live.premium && <p className="text-[11px] text-gray-500 mt-2">Your Premium monthly boost. Views and clicks are counted on paid boosts.</p>}
      <div className="flex gap-2 mt-3">
        <Link href={live.extendHref} data-cta="home-boost-keep-on-top" className="flex-1 text-center text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white py-1.5 rounded-full">Keep it on top</Link>
        <Link href="/boost" className="text-xs font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 px-3 py-1.5 rounded-full inline-flex items-center gap-1"><BarChart3 className="w-3 h-3" aria-hidden="true" />Results</Link>
      </div>
      {live.more > 0 && <p className="text-[11px] text-gray-500 mt-2">+{live.more} more running · <Link href="/boost" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">See all</Link></p>}
    </div>
  );
}
