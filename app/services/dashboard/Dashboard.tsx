"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Pause, Pencil, Play, Plus, Star, Trash2 } from "lucide-react";
import { CATEGORIES, gbp, type Package, type ServiceCategory } from "@/lib/services/catalog";

type Mine = { id: string; category: ServiceCategory; specialty: string; title: string; status: string; packages: Package[]; views: number; rating_avg: number; rating_count: number; orders_completed: number };
const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800";
const btn = "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200 hover:border-emerald-500";

export default function Dashboard() {
  const router = useRouter();
  const [listings, setListings] = useState<Mine[] | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/services/mine", { cache: "no-store" });
    if (r.status === 401) return router.replace("/login?redirect=/services/dashboard");
    const d = await r.json().catch(() => ({ listings: [] }));
    setListings(d.listings ?? []);
  }, [router]);
  useEffect(() => {
    load();
  }, [load]);

  async function act(id: string, how: "pause" | "resume" | "delete") {
    if (how === "delete" && !confirm("Delete this listing? Past orders and reviews are kept.")) return;
    await fetch(`/api/services/${id}`, how === "delete" ? { method: "DELETE" } : { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: how === "pause" ? "paused" : "active" }) });
    load();
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-8 sm:py-12 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link href="/services" className="text-xs font-semibold text-gray-500 hover:text-emerald-600">← GRID Services</Link>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-2">Seller dashboard</h1>
          </div>
          <Link href="/services/new" className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700"><Plus className="w-4 h-4" aria-hidden="true" /> New service</Link>
        </header>
        <section aria-labelledby="my-listings">
          <h2 id="my-listings" className="text-lg font-bold text-gray-900 dark:text-white mb-3">My services</h2>
          {listings === null ? (
            <div className="h-32 rounded-2xl bg-white dark:bg-zinc-900 animate-pulse" />
          ) : listings.length === 0 ? (
            <div className={`${card} p-8 text-center`}>
              <p className="font-semibold text-gray-900 dark:text-white">You haven&apos;t listed a service yet.</p>
              <p className="text-sm text-gray-500 mt-1">Session players, engineers and DJs earn on GRID with payment guaranteed up front.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {listings.map((l) => (
                <li key={l.id} className={`${card} p-4 flex flex-wrap items-center gap-4`}>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{CATEGORIES[l.category].label} · {l.specialty} {l.status === "paused" && <span className="ml-1 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300">Paused</span>}</p>
                    <Link href={`/services/${l.id}`} className="font-bold text-gray-900 dark:text-white hover:underline">{l.title}</Link>
                    <p className="text-xs text-gray-500 mt-1 flex flex-wrap gap-3">
                      <span>From {gbp(Math.min(...l.packages.map((p) => p.price_pence)))}</span>
                      <span className="inline-flex items-center gap-1"><Eye className="w-3.5 h-3.5" aria-hidden="true" /> {l.views} views</span>
                      <span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5" aria-hidden="true" /> {l.rating_count ? `${Number(l.rating_avg).toFixed(1)} (${l.rating_count})` : "No reviews yet"}</span>
                      <span>{l.orders_completed} completed</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/services/${l.id}/edit`} className={btn}><Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit</Link>
                    {l.status === "active" ? (
                      <button type="button" onClick={() => act(l.id, "pause")} className={btn}><Pause className="w-3.5 h-3.5" aria-hidden="true" /> Pause</button>
                    ) : (
                      <button type="button" onClick={() => act(l.id, "resume")} className={btn}><Play className="w-3.5 h-3.5" aria-hidden="true" /> Resume</button>
                    )}
                    <button type="button" onClick={() => act(l.id, "delete")} className={`${btn} hover:!border-red-500 hover:text-red-600`}><Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
