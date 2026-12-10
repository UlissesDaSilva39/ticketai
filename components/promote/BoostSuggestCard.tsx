"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Rocket, X } from "lucide-react";
import { PROMO_PLANS, type PromoKind } from "@/lib/promote/catalog";
import { pounds } from "@/lib/promote/boost-core";

type Suggestion = { kind: PromoKind; id: string; title: string; reason: string };
const HEADLINE: Record<PromoKind, string> = {
  post: "Boost your latest post",
  live: "Boost your live",
  listing: "Boost your listing",
  service: "Boost your service",
  group: "Boost your group",
  profile: "Boost your profile",
};
const HIDE_KEY = "grid:boost-card:hidden";

/** Right-column card: the one thing most worth boosting right now, with the exact price. Hidden for a week when dismissed. */
export default function BoostSuggestCard() {
  const [s, setS] = useState<Suggestion | null>(null);
  useEffect(() => {
    try {
      const hidden = Number(localStorage.getItem(HIDE_KEY) ?? 0);
      if (hidden && Date.now() - hidden < 7 * 86_400_000) return;
    } catch {
      /* storage unavailable: show it */
    }
    let alive = true;
    fetch("/api/promote/suggest", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d?.suggestion && setS(d.suggestion))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!s) return null;
  const hide = () => {
    setS(null);
    try {
      localStorage.setItem(HIDE_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
  };
  const price = pounds(PROMO_PLANS[0].pence);
  return (
    <div className="relative bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" data-testid="boost-suggest">
      <button type="button" onClick={hide} className="absolute top-3 right-3 text-gray-400 hover:text-gray-600" aria-label="Hide for a week">
        <X className="w-4 h-4" />
      </button>
      <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5 pr-6">
        <Rocket className="w-4 h-4 text-emerald-600" aria-hidden="true" />
        {HEADLINE[s.kind]}
      </p>
      <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-1 line-clamp-2">{s.kind === "profile" ? "Your profile" : `“${s.title}”`}</p>
      <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">{s.reason}</p>
      <Link href={`/boost?kind=${s.kind}&id=${s.id}`} data-cta="home-boost-suggest" className="mt-3 inline-flex items-center gap-1 rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 font-bold px-3 py-1 text-xs hover:bg-emerald-50 dark:hover:bg-emerald-900/20">
        {price} for 24 hours · Boost
      </Link>
    </div>
  );
}
