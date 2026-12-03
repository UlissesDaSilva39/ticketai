"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Heart } from "lucide-react";
import { CONDITIONS, DEPARTMENTS, conditionLabel, departmentById } from "@/lib/gear/catalog";

// GRID Marketplace: Gear. Sections, search, filters and results.
type Gear = {
  id: string; title: string; pricePence: number; wasPence: number | null; department: string; category: string; brand: string | null; model: string | null; year: number | null;
  condition: string; sellerType: string; acceptsOffers: boolean; shippingPence: number | null; collection: boolean; location: string | null; postcodeArea: string | null;
  miles: number | null; photo: string | null; promoted: boolean; returnsDays: number | null; seller: { id: string; name: string }; mine: boolean; saved?: boolean;
};

const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const field = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";

function deliveryText(g: Gear) {
  const parts: string[] = [];
  if (g.shippingPence !== null) parts.push(g.shippingPence === 0 ? "Free delivery" : `${gbp(g.shippingPence)} delivery`);
  if (g.collection) parts.push(`${parts.length ? "or collect" : "Collection only"}${g.location || g.postcodeArea ? `, ${g.location ?? g.postcodeArea}` : ""}${g.miles !== null ? ` (${g.miles} mi)` : ""}`);
  return parts.join(" · ");
}

/** Heart on a gear card: save it and get price-drop alerts. */
function SaveHeart({ id, initial }: { id: string; initial: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const toggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const next = !saved;
    setSaved(next);
    const res = await fetch(`/api/marketplace/gear/${id}/save`, { method: next ? "POST" : "DELETE" }).catch(() => null);
    if (res?.status === 401) return router.push("/login?redirect=/marketplace");
    if (!res?.ok) setSaved(!next);
  };
  return (
    <button type="button" onClick={toggle} aria-pressed={saved} aria-label={saved ? "Saved: tap to unsave" : "Save this gear"} className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/40 backdrop-blur grid place-items-center text-white hover:bg-black/60">
      <Heart className={`w-4 h-4 ${saved ? "fill-red-500 text-red-500" : ""}`} aria-hidden="true" />
    </button>
  );
}

export function GearCard({ g }: { g: Gear }) {
  const dept = departmentById(g.department);
  const cat = dept?.categories.find((c) => c.id === g.category)?.label;
  return (
    <Link href={`/marketplace/gear/${g.id}`} className="group bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden hover:border-emerald-400 transition-colors flex flex-col">
      <div className="relative aspect-[4/3] bg-gradient-to-br from-zinc-700 to-zinc-950">
        {g.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={g.photo} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-4xl" aria-hidden="true">{dept?.emoji}</span>
        )}
        <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[11px] font-bold ${g.condition === "brand_new" ? "bg-emerald-600 text-white" : "bg-white text-gray-900"}`}>{conditionLabel(g.condition)}</span>
        {!g.mine && <SaveHeart id={g.id} initial={!!g.saved} />}
        {g.promoted && <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-amber-400 text-[11px] font-bold text-gray-900">Promoted</span>}
      </div>
      <div className="p-3 flex-1 flex flex-col">
        <p className="text-sm font-bold text-gray-900 dark:text-white line-clamp-2 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">{g.title}</p>
        <p className="text-xs text-gray-500 truncate">{[cat, g.year].filter(Boolean).join(" · ")}</p>
        <p className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{gbp(g.pricePence)} {g.wasPence && <span className="text-xs font-normal line-through text-gray-400">{gbp(g.wasPence)}</span>}</p>
        <p className="text-xs text-gray-600 dark:text-gray-400">{deliveryText(g)}</p>
        <p className="mt-auto pt-1 text-xs font-semibold">
          {g.wasPence ? <span className="text-emerald-700 dark:text-emerald-400">Price dropped</span> : g.acceptsOffers ? <span className="text-emerald-700 dark:text-emerald-400">Accepts offers</span> : null}
          {g.sellerType === "business" && <span className="block text-gray-700 dark:text-gray-300">Shop · {g.returnsDays ?? 14}-day returns</span>}
        </p>
      </div>
    </Link>
  );
}

export default function GearBrowser() {
  const router = useRouter();
  const [alertNote, setAlertNote] = useState("");
  const [dept, setDept] = useState<string | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [conds, setConds] = useState<string[]>([]);
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [near, setNear] = useState("");
  const [nearApplied, setNearApplied] = useState("");
  const [radius, setRadius] = useState(25);
  const [shops, setShops] = useState(false);
  const [offers, setOffers] = useState(false);
  const [sort, setSort] = useState("new");
  const [data, setData] = useState<{ listings: Gear[]; facets: Record<string, number>; near: { area: string; place: string | null; unknown?: boolean } | null } | null>(null);
  const [error, setError] = useState("");

  const url = useMemo(() => {
    const p = new URLSearchParams();
    if (dept) p.set("dept", dept);
    if (cat) p.set("cat", cat);
    if (query) p.set("q", query);
    if (conds.length) p.set("cond", conds.join(","));
    if (min) p.set("min", min);
    if (max) p.set("max", max);
    if (nearApplied) { p.set("near", nearApplied); p.set("radius", String(radius)); }
    if (shops) p.set("shops", "1");
    if (offers) p.set("offers", "1");
    if (sort !== "new") p.set("sort", sort);
    return `/api/marketplace/gear?${p}`;
  }, [dept, cat, query, conds, min, max, nearApplied, radius, shops, offers, sort]);

  useEffect(() => {
    let live = true;
    fetch(url, { cache: "no-store" })
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => { if (!live) return; if (ok) { setData(d); setError(""); } else setError(d.error || "Couldn't load gear."); })
      .catch(() => live && setError("Couldn't load gear."));
    return () => { live = false; };
  }, [url]);

  const d = departmentById(dept);
  const alertMe = async () => {
    setAlertNote("");
    const res = await fetch("/api/marketplace/alerts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ dept, cat, q: query, cond: conds, min, max, near: nearApplied, radius, shops, offers }) }).catch(() => null);
    if (res?.status === 401) return router.push("/login?redirect=/marketplace");
    const r = await res?.json().catch(() => ({}));
    setAlertNote(res?.ok ? `Alert on: “${r.label}”. We'll tell you when new gear matches.` : r?.error || "Couldn't save the alert.");
  };
  const toggle = (c: string) => setConds((xs) => (xs.includes(c) ? xs.filter((x) => x !== c) : [...xs, c]));
  const listings = data?.listings ?? null;

  return (
    <div className="space-y-4">
      <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }} className="flex gap-2">
        <label className="flex-1"><span className="sr-only">Search gear</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} placeholder="Search gear: “CDJ-3000”, “Stratocaster”, “SM7B”, “Prophet”…" className="w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </label>
        <button type="submit" className="px-4 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white">Search</button>
        <button type="button" onClick={alertMe} disabled={!dept && !query} title={!dept && !query ? "Pick a section or search first" : "Get told when new gear matches"} className="px-4 py-2.5 rounded-xl text-sm font-bold border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-40 inline-flex items-center gap-1.5"><Bell className="w-4 h-4" aria-hidden="true" />Alert me</button>
      </form>
      {alertNote && <p className="text-sm text-emerald-700 dark:text-emerald-400 -mt-2" role="status">{alertNote} <Link href="/saved?tab=gear" className="underline">Manage alerts</Link></p>}

      <nav aria-label="Gear sections" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {DEPARTMENTS.map((x) => {
          const on = x.id === dept;
          const n = !dept ? data?.facets[x.id] : undefined;
          return (
            <button key={x.id} type="button" aria-pressed={on} onClick={() => { setDept(on ? null : x.id); setCat(null); }} className={`rounded-xl p-2.5 text-center text-xs font-semibold transition-colors ${on ? "bg-emerald-600 text-white" : "bg-emerald-50 dark:bg-emerald-900/20 text-gray-800 dark:text-gray-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"}`}>
              <span className="block text-xl" aria-hidden="true">{x.emoji}</span>{x.label}{n ? <span className={on ? "text-emerald-100" : "text-gray-500"}> · {n}</span> : null}
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-12 gap-5">
        <details className="col-span-12 md:col-span-3 md:open:block group" open>
          <summary className="md:hidden cursor-pointer text-sm font-bold text-gray-700 dark:text-gray-300 py-1">Filters</summary>
          <div className="space-y-5 text-sm">
            {d && (
              <div>
                <p className="font-bold text-gray-900 dark:text-white">{d.label}</p>
                <ul className="mt-1 space-y-0.5">
                  <li><button type="button" onClick={() => setCat(null)} className={`hover:text-emerald-700 ${!cat ? "font-bold text-emerald-700 dark:text-emerald-400" : "text-gray-600 dark:text-gray-400"}`}>All {d.label}</button></li>
                  {d.categories.map((c) => (
                    <li key={c.id}><button type="button" onClick={() => setCat(c.id)} className={`text-left hover:text-emerald-700 ${cat === c.id ? "font-bold text-emerald-700 dark:text-emerald-400" : "text-gray-600 dark:text-gray-400"}`}>{c.label}{data?.facets[c.id] ? <span className="text-gray-400"> · {data.facets[c.id]}</span> : null}</button></li>
                  ))}
                </ul>
              </div>
            )}
            <fieldset><legend className="font-bold text-gray-900 dark:text-white">Condition</legend>
              <div className="mt-1 space-y-1">{CONDITIONS.map((c) => <label key={c.id} className="flex items-center gap-2 text-gray-700 dark:text-gray-300"><input type="checkbox" checked={conds.includes(c.id)} onChange={() => toggle(c.id)} className="w-4 h-4 accent-emerald-600" />{c.label}</label>)}</div>
            </fieldset>
            <fieldset><legend className="font-bold text-gray-900 dark:text-white">Price (£)</legend>
              <div className="mt-1 flex gap-2"><label className="flex-1"><span className="sr-only">Minimum price</span><input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} placeholder="min" className={field} /></label><label className="flex-1"><span className="sr-only">Maximum price</span><input inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} placeholder="max" className={field} /></label></div>
            </fieldset>
            <fieldset><legend className="font-bold text-gray-900 dark:text-white">Delivery or collection near me</legend>
              <form onSubmit={(e) => { e.preventDefault(); setNearApplied(near.trim()); }} className="mt-1 space-y-2">
                <div className="flex gap-2"><label className="flex-1"><span className="sr-only">Your postcode</span><input value={near} onChange={(e) => setNear(e.target.value)} maxLength={8} placeholder="Your postcode, e.g. E8" className={field} /></label><button type="submit" className="px-3 rounded-lg text-xs font-bold bg-emerald-600 text-white">Go</button></div>
                <label className="block text-xs text-gray-600 dark:text-gray-400">Collection within
                  <select value={radius} onChange={(e) => setRadius(Number(e.target.value))} className={`mt-1 ${field}`}>{[5, 10, 25, 50, 100].map((r) => <option key={r} value={r}>{r} miles</option>)}</select>
                </label>
                {data?.near?.unknown && <p className="text-xs text-red-600">We couldn&apos;t find that postcode.</p>}
                {data?.near?.place && <p className="text-xs text-gray-500">Near {data.near.place} ({data.near.area}) · delivery items shown too</p>}
              </form>
            </fieldset>
            <fieldset><legend className="font-bold text-gray-900 dark:text-white">Seller</legend>
              <label className="mt-1 flex items-center gap-2 text-gray-700 dark:text-gray-300"><input type="checkbox" checked={shops} onChange={(e) => setShops(e.target.checked)} className="w-4 h-4 accent-emerald-600" />Shops (14-day returns)</label>
              <label className="mt-1 flex items-center gap-2 text-gray-700 dark:text-gray-300"><input type="checkbox" checked={offers} onChange={(e) => setOffers(e.target.checked)} className="w-4 h-4 accent-emerald-600" />Accepts offers</label>
            </fieldset>
          </div>
        </details>

        <section className="col-span-12 md:col-span-9" aria-label="Gear for sale">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-gray-600 dark:text-gray-400" role="status">{listings ? <><b className="text-gray-900 dark:text-white">{listings.length}</b> {listings.length === 1 ? "result" : "results"}{d ? ` · ${d.label}` : ""}{query ? ` for “${query}”` : ""}</> : "Loading…"}</p>
            <label className="text-gray-600 dark:text-gray-400">Sort{" "}
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-sm font-semibold text-gray-900 dark:text-white">
                <option value="new">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>{nearApplied && <option value="near">Nearest</option>}
              </select>
            </label>
          </div>
          {error ? (
            <p className="mt-3 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 text-center text-gray-600 dark:text-gray-400">{error}</p>
          ) : listings && listings.length === 0 ? (
            <div className="mt-3 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 text-center">
              <p className="text-3xl" aria-hidden="true">{d?.emoji ?? "🎛️"}</p>
              <p className="mt-2 font-bold text-gray-900 dark:text-white">{query || conds.length || min || max || nearApplied || shops || offers ? "Nothing matches those filters yet" : `No ${d ? d.label.toLowerCase() : "gear"} for sale yet`}</p>
              <p className="text-sm text-gray-500 mt-1">Got gear you don&apos;t use? Sell it to GRID&apos;s musicians, DJs and studios in two minutes.</p>
              <Link href="/marketplace/gear/sell" className="mt-4 inline-block px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Sell your gear</Link>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">{(listings ?? []).map((g) => <GearCard key={g.id} g={g} />)}</div>
          )}
        </section>
      </div>
    </div>
  );
}
