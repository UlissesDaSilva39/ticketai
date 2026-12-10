"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Heart, History, Search, Sparkles, TrendingDown, Truck, X } from "lucide-react";
import { CONDITIONS, DEPARTMENTS, conditionLabel, departmentById } from "@/lib/gear/catalog";
import { clearRecent, readRecent, type RecentGear } from "@/lib/gear/recent";
import DeptIcon from "./DeptIcon";
import { PromoBanner, ProtectionModal, SellNudge } from "./GearPromos";
import PromoSeen from "@/components/promote/PromoSeen";

// GRID Marketplace: Gear. Sections, search, filters and results.
type Gear = {
  id: string; title: string; pricePence: number; wasPence: number | null; department: string; category: string; brand: string | null; model: string | null; year: number | null;
  condition: string; sellerType: string; acceptsOffers: boolean; shippingPence: number | null; collection: boolean; location: string | null; postcodeArea: string | null;
  miles: number | null; photo: string | null; promoted: boolean; returnsDays: number | null; seller: { id: string; name: string }; mine: boolean; saved?: boolean; createdAt?: string;
};

const SELL_HREF = "/marketplace/gear/sell";
// What people search for most on music gear shops; one tap runs the search.
const POPULAR = ["CDJ-3000", "Technics 1210", "SM7B", "Stratocaster", "Prophet", "Focusrite", "Moving head", "Roland TR-8S"];
const NEW_HOURS = 48;
const isNew = (g: Gear) => !!g.createdAt && Date.now() - new Date(g.createdAt).getTime() < NEW_HOURS * 3600000;
const pctOff = (g: Gear) => (g.wasPence ? Math.round((1 - g.pricePence / g.wasPence) * 100) : 0);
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
          <span className="absolute inset-0 grid place-items-center text-emerald-300/80"><DeptIcon dept={dept?.id} className="w-12 h-12" /></span>
        )}
        <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${g.condition === "brand_new" ? "bg-emerald-600 text-white" : "bg-white text-gray-900"}`}>{conditionLabel(g.condition)}</span>
          {isNew(g) && <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-gray-900 text-white inline-flex items-center gap-1"><Sparkles className="w-3 h-3" aria-hidden="true" />Just listed</span>}
        </div>
        {pctOff(g) > 0 && <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white">−{pctOff(g)}%</span>}
        {!g.mine && <SaveHeart id={g.id} initial={!!g.saved} />}
        {g.promoted && <><span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-amber-400 text-[11px] font-bold text-gray-900">Promoted</span><PromoSeen kind="listing" id={g.id} /></>}
      </div>
      <div className="p-3 flex-1 flex flex-col">
        <p className="text-sm font-bold text-gray-900 dark:text-white line-clamp-2 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">{g.title}</p>
        <p className="text-xs text-gray-500 truncate">{[cat, g.year].filter(Boolean).join(" · ")}</p>
        <p className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{gbp(g.pricePence)} {g.wasPence && <span className="text-xs font-normal line-through text-gray-400">{gbp(g.wasPence)}</span>}</p>
        <p className={`text-xs ${g.shippingPence === 0 ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-gray-600 dark:text-gray-400"}`}>{g.shippingPence === 0 && <Truck className="inline w-3.5 h-3.5 mr-1 -mt-0.5" aria-hidden="true" />}{deliveryText(g)}</p>
        <p className="mt-auto pt-1 text-xs font-semibold">
          {g.wasPence ? <span className="text-red-600 dark:text-red-400 inline-flex items-center gap-1"><TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />Price dropped</span> : g.acceptsOffers ? <span className="text-emerald-700 dark:text-emerald-400">Accepts offers</span> : null}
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
  const [free, setFree] = useState(false);
  const [drops, setDrops] = useState(false);
  const [protection, setProtection] = useState(false);
  const [recent, setRecent] = useState<RecentGear[]>([]);
  // Read after the first paint (browser-only storage), so server and browser HTML match.
  useEffect(() => { const t = setTimeout(() => setRecent(readRecent()), 0); return () => clearTimeout(t); }, []);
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
    if (free) p.set("free", "1");
    if (drops) p.set("drops", "1");
    if (sort !== "new") p.set("sort", sort);
    return `/api/marketplace/gear?${p}`;
  }, [dept, cat, query, conds, min, max, nearApplied, radius, shops, offers, free, drops, sort]);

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
  const filtered = !!(query || conds.length || min || max || nearApplied || shops || offers || free || drops);
  const clearAll = () => { setQ(""); setQuery(""); setConds([]); setMin(""); setMax(""); setNear(""); setNearApplied(""); setShops(false); setOffers(false); setFree(false); setDrops(false); setCat(null); };
  const runSearch = (term: string) => { setQ(term); setQuery(term); };
  // Quick filters: one tap, like a shop's "deals" bar.
  const quick: { label: string; on: boolean; flip: () => void; icon?: React.ReactNode }[] = [
    { label: "Free delivery", on: free, flip: () => setFree(!free), icon: <Truck className="w-3.5 h-3.5" aria-hidden="true" /> },
    { label: "Price drops", on: drops, flip: () => setDrops(!drops), icon: <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" /> },
    { label: "Accepts offers", on: offers, flip: () => setOffers(!offers) },
    { label: "Brand new", on: conds.includes("brand_new"), flip: () => toggle("brand_new") },
    { label: "Under £100", on: max === "100" && !min, flip: () => { setMin(""); setMax(max === "100" ? "" : "100"); } },
    { label: "Under £500", on: max === "500" && !min, flip: () => { setMin(""); setMax(max === "500" ? "" : "500"); } },
    { label: "Shops", on: shops, flip: () => setShops(!shops) },
  ];

  return (
    <div className="space-y-4">
      <PromoBanner sellHref={SELL_HREF} onOffers={() => { setOffers(true); setDrops(false); }} onProtection={() => setProtection(true)} />
      <ProtectionModal open={protection} onClose={() => setProtection(false)} />
      <SellNudge sellHref={SELL_HREF} />
      <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }} className="flex flex-wrap sm:flex-nowrap gap-2">
        <label className="basis-full sm:basis-auto flex-1"><span className="sr-only">Search gear</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} placeholder="Search gear: “CDJ-3000”, “Stratocaster”, “SM7B”, “Prophet”…" className="w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </label>
        <button type="submit" className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white">Search</button>
        <button type="button" onClick={alertMe} disabled={!dept && !query} title={!dept && !query ? "Pick a section or search first" : "Get told when new gear matches"} className="flex-1 sm:flex-none justify-center px-4 py-2.5 rounded-xl text-sm font-bold border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-40 inline-flex items-center gap-1.5"><Bell className="w-4 h-4" aria-hidden="true" />Alert me</button>
      </form>
      {alertNote && <p className="text-sm text-emerald-700 dark:text-emerald-400 -mt-2" role="status">{alertNote} <Link href="/saved?tab=gear" className="underline">Manage alerts</Link></p>}
      <div className="flex flex-wrap items-center gap-1.5 -mt-1 text-xs">
        <span className="text-gray-500 font-semibold mr-1">Popular:</span>
        {POPULAR.map((t) => <button key={t} type="button" onClick={() => runSearch(t)} className={`px-2.5 py-1 rounded-full border transition-colors ${query === t ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" : "border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-gray-700 dark:text-gray-300 hover:border-emerald-500"}`}><Search className="inline w-3 h-3 mr-1 -mt-0.5 text-gray-400" aria-hidden="true" />{t}</button>)}
      </div>

      <nav aria-label="Gear sections" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {DEPARTMENTS.map((x) => {
          const on = x.id === dept;
          const n = !dept ? data?.facets[x.id] : undefined;
          return (
            <button key={x.id} type="button" aria-pressed={on} onClick={() => { setDept(on ? null : x.id); setCat(null); }} className={`group rounded-xl p-2.5 text-center text-xs font-semibold border transition-colors ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800 text-gray-800 dark:text-gray-200 hover:border-emerald-500"}`}>
              <span className={`mx-auto mb-1.5 w-10 h-10 rounded-full grid place-items-center transition-colors ${on ? "bg-white/15 text-white" : "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-100"}`}><DeptIcon dept={x.id} className="w-5 h-5" /></span>{x.label}{n ? <span className={on ? "text-emerald-100" : "text-gray-500"}> · {n}</span> : null}
            </button>
          );
        })}
      </nav>

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Quick filters">
        {quick.map((f) => <button key={f.label} type="button" aria-pressed={f.on} onClick={f.flip} className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${f.on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500"}`}>{f.icon}{f.label}{f.on && <X className="w-3 h-3" aria-hidden="true" />}</button>)}
        {filtered && <button type="button" onClick={clearAll} className="shrink-0 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Clear all</button>}
      </div>

      {recent.length > 0 && (
        <section aria-label="Recently viewed" className="rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-3">
          <div className="flex items-center justify-between"><h2 className="text-sm font-bold text-gray-900 dark:text-white inline-flex items-center gap-1.5"><History className="w-4 h-4 text-emerald-600" aria-hidden="true" />Recently viewed</h2><button type="button" onClick={() => { clearRecent(); setRecent([]); }} className="text-xs text-gray-500 hover:text-emerald-700">Clear</button></div>
          <div className="mt-2 flex gap-3 overflow-x-auto pb-1">
            {recent.map((r) => (
              <Link key={r.id} href={`/marketplace/gear/${r.id}`} className="shrink-0 w-32 group">
                <div className="relative w-32 h-24 rounded-lg overflow-hidden bg-gradient-to-br from-zinc-700 to-zinc-950 grid place-items-center text-emerald-300/80">
                  {r.photo && r.photo.startsWith("https://") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.photo} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                  ) : <DeptIcon dept={r.dept} className="w-8 h-8" />}
                </div>
                <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-white line-clamp-1 group-hover:text-emerald-700">{r.title}</p>
                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">{gbp(r.pricePence)}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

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
              <span className="mx-auto w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 grid place-items-center"><DeptIcon dept={d?.id} className="w-7 h-7" /></span>
              <p className="mt-3 font-bold text-gray-900 dark:text-white">{filtered ? "Nothing matches those filters yet" : `Be one of the first to sell ${d ? d.label.toLowerCase() : "gear"} on GRID`}</p>
              <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">{filtered ? "Turn on an alert and we'll tell you the moment matching gear is listed." : "Early listings get seen first by GRID's musicians, DJs, studios and venues. It's free to list, and you only pay 6% when it sells."}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Link href={SELL_HREF} className="inline-block px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Sell your gear</Link>
                {(dept || query) && <button type="button" onClick={alertMe} className="px-5 py-2.5 rounded-lg text-sm font-bold border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5"><Bell className="w-4 h-4" aria-hidden="true" />Alert me</button>}
                {filtered && <button type="button" onClick={clearAll} className="px-5 py-2.5 rounded-lg text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Clear filters</button>}
              </div>
              <ol className="mt-6 grid sm:grid-cols-3 gap-3 text-left">
                {[["1", "Snap a few photos", "Add the brand, model and condition."], ["2", "Set your price", "Take offers if you like. Delivery or collection."], ["3", "Get paid safely", "Money is released to your GRID balance once it arrives."]].map(([n, t, x]) => (
                  <li key={n} className="rounded-xl bg-gray-50 dark:bg-zinc-950 p-3"><p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Step {n}</p><p className="text-sm font-bold text-gray-900 dark:text-white">{t}</p><p className="text-xs text-gray-500">{x}</p></li>
                ))}
              </ol>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">{(listings ?? []).map((g) => <GearCard key={g.id} g={g} />)}</div>
          )}
        </section>
      </div>
    </div>
  );
}
