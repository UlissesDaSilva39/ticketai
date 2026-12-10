"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Trophy, X } from "lucide-react";

type Milestone = { key: string; label: string };

/** A milestone worth celebrating (first sale, 100 followers…), shown once, with a one-click post. */
export default function MilestoneCard() {
  const [m, setM] = useState<Milestone | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/create/milestones", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d?.milestones?.[0] && setM(d.milestones[0]))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!m) return null;
  const seen = () => void fetch("/api/create/milestones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: m.key }) }).catch(() => undefined);
  return (
    <div className="relative bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" data-testid="milestone-card">
      <button type="button" onClick={() => { seen(); setM(null); }} className="absolute top-3 right-3 text-gray-400 hover:text-gray-600" aria-label="Hide">
        <X className="w-4 h-4" />
      </button>
      <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5 pr-6"><Trophy className="w-4 h-4 text-amber-500" aria-hidden="true" />🎉 {m.label}</p>
      <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Well done. Want to celebrate it with the people who helped?</p>
      <Link href={`/create?template=milestone&milestone=${m.key}`} className="mt-3 inline-block rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 font-bold px-3 py-1 text-xs hover:bg-emerald-50 dark:hover:bg-emerald-900/20">Make a post</Link>
    </div>
  );
}
