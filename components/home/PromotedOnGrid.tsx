"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Rocket } from "lucide-react";
import PromoSeen from "@/components/promote/PromoSeen";

type Item = { id: string; title: string; image: string | null; author: { name: string; username: string | null; avatar: string | null }; sub: string | null; action: { label: string; href: string }; mine: boolean };
const TINTS = ["from-emerald-500 to-teal-600", "from-pink-400 to-orange-400", "from-indigo-400 to-sky-400"];

/** "Promoted on GRID": up to 3 boosted posts at the top of Home (paid boosts and the Premium monthly boost). Hidden when none. */
export default function PromotedOnGrid() {
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/feed/promoted", { cache: "no-store", credentials: "include" })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => alive && setItems(Array.isArray(d.items) ? d.items : []))
        .catch(() => alive && setItems([]));
    load();
    // A post boosted from the feed shows here straight away.
    window.addEventListener("grid:boosted", load);
    return () => {
      alive = false;
      window.removeEventListener("grid:boosted", load);
    };
  }, []);
  if (!items?.length) return null;
  return (
    <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" aria-label="Promoted on GRID" data-testid="promoted-on-grid">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
          <Rocket className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" /> Promoted on GRID
        </p>
        <Link href="/boost" data-cta="home-promote-yours" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Promote yours →</Link>
      </div>
      <ul className={`grid gap-3 mt-3 ${items.length === 1 ? "grid-cols-1" : items.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
        {items.map((it, i) => (
          <li key={it.id} data-promo-card className="rounded-lg border border-gray-200 dark:border-zinc-800 overflow-hidden flex flex-col">
            <PromoSeen kind="post" id={it.id} />
            <Link href={`/post/${it.id}`} className="block h-20 relative" aria-label={it.title}>
              {it.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.image} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className={`w-full h-full grid place-items-center bg-gradient-to-br ${TINTS[i % TINTS.length]} text-white font-bold text-lg`} aria-hidden="true">{it.author.name.slice(0, 1).toUpperCase()}</span>
              )}
              {it.mine && <span className="absolute top-1.5 left-1.5 rounded-full bg-white/90 dark:bg-zinc-900/90 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">Yours</span>}
            </Link>
            <div className="p-2 flex flex-col flex-1">
              <Link href={`/post/${it.id}`} className="text-xs font-bold text-gray-900 dark:text-white truncate hover:underline">{it.title}</Link>
              <p className="text-[11px] text-gray-500 truncate">{[it.author.name, it.sub].filter(Boolean).join(" · ")}</p>
              <Link href={it.action.href} className="mt-1.5 self-start inline-block text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-full">{it.action.label}</Link>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-gray-400 mt-2">Promoted posts are paid boosts or a Premium monthly boost. Up to 3 at a time, shared fairly.</p>
    </section>
  );
}
