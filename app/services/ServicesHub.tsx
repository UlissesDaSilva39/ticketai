"use client";
import HelpLink from "@/components/help/HelpLink";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Headphones, Music2, Plus, Search, ShieldCheck, Sliders, Star, Wallet } from "lucide-react";
import ServiceCard, { type ServiceCardData } from "@/components/services/ServiceCard";
import { CATEGORIES, SERVICE_GENRES, isCategory, type ServiceCategory } from "@/lib/services/catalog";

const TABS: { id: ServiceCategory | ""; label: string; Icon: typeof Music2 }[] = [
  { id: "", label: "All services", Icon: Star },
  { id: "musician", label: "Session musicians", Icon: Music2 },
  { id: "engineer", label: "Sound engineers", Icon: Sliders },
  { id: "dj", label: "DJs", Icon: Headphones },
];
const select = "px-3 py-2 rounded-full border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-emerald-500";

export default function ServicesHub() {
  const router = useRouter();
  const sp = useSearchParams();
  const initialCat = sp.get("category");
  const [category, setCategory] = useState<ServiceCategory | "">(isCategory(initialCat) ? initialCat : "");
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [specialty, setSpecialty] = useState("");
  const [genre, setGenre] = useState("");
  const [mode, setMode] = useState("");
  const [city, setCity] = useState("");
  const [max, setMax] = useState("");
  const [sort, setSort] = useState("");
  const [result, setResult] = useState<{ key: string; list: ServiceCardData[] } | null>(null);

  const params = new URLSearchParams(Object.entries({ category, q, specialty, genre, mode, city, max, sort }).filter(([, v]) => v) as [string, string][]);
  const key = params.toString();

  useEffect(() => {
    const t = setTimeout(async () => {
      const r = await fetch(`/api/services?${key}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({ listings: [] }));
      setResult({ key, list: d.listings ?? [] });
    }, 250);
    return () => clearTimeout(t);
  }, [key]);

  const list = result?.key === key ? result.list : null;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950">
      <section className="bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white px-4 pt-12 pb-16">
        <div className="max-w-6xl mx-auto">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">GRID Services</p>
          <h1 className="text-3xl sm:text-5xl font-bold mt-2 max-w-3xl">Hire session musicians, sound engineers and DJs</h1>
          <p className="text-emerald-50/90 mt-3 max-w-2xl">Clear packages, real reviews, and your payment is held safely until you&apos;re happy with the work.</p>
          <div className="mt-2"><HelpLink id="services-how" label="How hiring on GRID works" dark /></div>
          <form onSubmit={(e) => e.preventDefault()} className="mt-6 max-w-2xl flex items-center gap-2 bg-white rounded-full p-1.5 pl-4">
            <Search className="w-5 h-5 text-gray-400 flex-none" aria-hidden="true" />
            <label htmlFor="svc-q" className="sr-only">Search services</label>
            <input id="svc-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “mixing”, “wedding DJ” or “session guitar”" className="flex-1 min-w-0 py-2 text-gray-900 bg-transparent focus:outline-none" />
          </form>
          <div className="flex flex-wrap gap-x-6 gap-y-2 mt-5 text-sm text-emerald-50/90">
            {[[ShieldCheck, "Payment held until you approve"], [Star, "Verified reviews only"], [Wallet, "Free to list"]].map(([I, t]) => {
              const Icon = I as typeof Star;
              return <span key={t as string} className="inline-flex items-center gap-1.5"><Icon className="w-4 h-4" aria-hidden="true" /> {t as string}</span>;
            })}
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 -mt-6">
        <div role="tablist" aria-label="Category" className="flex gap-2 overflow-x-auto bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-2 shadow-sm">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={category === id}
              onClick={() => {
                setCategory(id);
                setSpecialty("");
                router.replace(id ? `/services?category=${id}` : "/services", { scroll: false });
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-colors ${category === id ? "bg-emerald-600 text-white" : "text-gray-700 dark:text-gray-300 hover:bg-emerald-50 dark:hover:bg-zinc-800"}`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" /> {label}
            </button>
          ))}
          <Link href="/services/new" className="ml-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 whitespace-nowrap hover:bg-emerald-50 dark:hover:bg-emerald-900/20">
            <Plus className="w-4 h-4" aria-hidden="true" /> Sell a service
          </Link>
        </div>

        <div className="flex flex-wrap gap-2 mt-4" aria-label="Filters">
          {category && (
            <select aria-label="Speciality" value={specialty} onChange={(e) => setSpecialty(e.target.value)} className={select}>
              <option value="">All specialities</option>
              {CATEGORIES[category].specialties.map((s) => <option key={s}>{s}</option>)}
            </select>
          )}
          <select aria-label="Genre" value={genre} onChange={(e) => setGenre(e.target.value)} className={select}>
            <option value="">Any genre</option>
            {SERVICE_GENRES.map((g) => <option key={g}>{g}</option>)}
          </select>
          <select aria-label="Remote or on-site" value={mode} onChange={(e) => setMode(e.target.value)} className={select}>
            <option value="">Remote or on-site</option>
            <option value="remote">Remote (online)</option>
            <option value="onsite">On-site (in person)</option>
          </select>
          <input aria-label="City" value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className={`${select} w-32`} />
          <select aria-label="Budget" value={max} onChange={(e) => setMax(e.target.value)} className={select}>
            <option value="">Any budget</option>
            {[50, 100, 250, 500, 1000].map((m) => <option key={m} value={m}>Up to £{m}</option>)}
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} className={select}>
            <option value="">Newest</option>
            <option value="rating">Best rated</option>
            <option value="price">Lowest price</option>
          </select>
        </div>

        <section aria-live="polite" className="mt-6 pb-16">
          {list === null ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-72 rounded-2xl bg-white dark:bg-zinc-900 animate-pulse" />)}</div>
          ) : list.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-10 text-center">
              <p className="font-bold text-gray-900 dark:text-white">No services match yet.</p>
              <p className="text-sm text-gray-500 mt-1">Are you a {category ? CATEGORIES[category].label.toLowerCase() : "musician, engineer or DJ"}? Be one of the first on GRID Services.</p>
              <Link href="/services/new" className="inline-flex items-center gap-1.5 mt-4 px-5 py-2.5 rounded-full font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-700"><Plus className="w-4 h-4" aria-hidden="true" /> Sell a service</Link>
            </div>
          ) : (
            <>
              <p className="text-sm text-gray-500 mb-3">{list.length} service{list.length === 1 ? "" : "s"}</p>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((s) => <li key={s.id} className="flex"><ServiceCard s={s} /></li>)}</ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
