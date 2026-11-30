"use client";

import { useState } from "react";
import { Check, Clock, RefreshCw, Timer } from "lucide-react";
import MessageButton from "@/components/MessageButton";
import { buyerFee, gbp, type Addon, type Package, type Tier } from "@/lib/services/catalog";

type L = { id: string; seller_id: string; mode: "remote" | "onsite" | "both"; packages: Package[]; addons: Addon[] };

/** Package picker on a listing. (Secure checkout is added in Services phase B.) */
export default function OrderPanel({ listing, isOwner }: { listing: L; sellerName: string; isOwner: boolean; signedIn: boolean; unavailable: string[] }) {
  const [tier, setTier] = useState<Tier>(listing.packages[Math.min(1, listing.packages.length - 1)].tier);
  const [addons, setAddons] = useState<string[]>([]);
  const p = listing.packages.find((x) => x.tier === tier) ?? listing.packages[0];
  const price = p.price_pence + listing.addons.filter((a) => addons.includes(a.id)).reduce((s, a) => s + a.price_pence, 0);

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden">
      {listing.packages.length > 1 && (
        <div role="tablist" aria-label="Packages" className="grid border-b border-gray-200 dark:border-zinc-800" style={{ gridTemplateColumns: `repeat(${listing.packages.length}, 1fr)` }}>
          {listing.packages.map((x) => (
            <button key={x.tier} type="button" role="tab" aria-selected={tier === x.tier} onClick={() => setTier(x.tier)} className={`py-3 text-sm font-bold border-b-2 -mb-px ${tier === x.tier ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-gray-500"}`}>
              {x.tier[0].toUpperCase() + x.tier.slice(1)}
            </button>
          ))}
        </div>
      )}
      <div className="p-5 space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-bold text-gray-900 dark:text-white">{p.name}</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">{gbp(p.price_pence)}</p>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
          {listing.mode !== "onsite" && <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4" aria-hidden="true" /> {p.delivery_days}-day delivery</span>}
          {listing.mode !== "onsite" && <span className="inline-flex items-center gap-1"><RefreshCw className="w-4 h-4" aria-hidden="true" /> {p.revisions} revision{p.revisions === 1 ? "" : "s"}</span>}
          {listing.mode !== "remote" && <span className="inline-flex items-center gap-1"><Timer className="w-4 h-4" aria-hidden="true" /> {p.hours} hours on site</span>}
        </div>
        {p.includes.length > 0 && (
          <ul className="space-y-1.5 text-sm">
            {p.includes.map((i) => <li key={i} className="flex gap-2 text-gray-700 dark:text-gray-300"><Check className="w-4 h-4 text-emerald-600 flex-none mt-0.5" aria-hidden="true" /> {i}</li>)}
          </ul>
        )}
        {listing.addons.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">Extras</legend>
            {listing.addons.map((a) => (
              <label key={a.id} className="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
                <span className="flex items-center gap-2"><input type="checkbox" checked={addons.includes(a.id)} onChange={(e) => setAddons((x) => (e.target.checked ? [...x, a.id] : x.filter((y) => y !== a.id)))} className="w-4 h-4 accent-emerald-600" /> {a.name}</span>
                <span className="font-semibold">+{gbp(a.price_pence)}</span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex justify-between text-sm text-gray-600 dark:text-gray-400 border-t border-gray-100 dark:border-zinc-800 pt-3">
          <span>Total with service fee</span>
          <span className="font-bold text-gray-900 dark:text-white">{gbp(price + buyerFee(price))}</span>
        </div>
        {!isOwner && (
          <div className="[&_button]:w-full [&_button]:justify-center">
            <MessageButton otherUserId={listing.seller_id} />
          </div>
        )}
      </div>
    </div>
  );
}
