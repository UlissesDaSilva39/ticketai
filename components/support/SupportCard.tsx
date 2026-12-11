"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Coffee, ShoppingBag, Users } from "lucide-react";
import CoffeeDialog from "@/components/coins/CoffeeDialog";
import ShopPanel from "@/components/shop/ShopPanel";
import { COFFEES, DEFAULT_COFFEE, cups } from "@/lib/coffee";

/** "Support <name>" card for profiles and EPKs: buy them a coffee, and open their shop. */
export default function SupportCard({ creatorId, name, username, signedIn, loginBack, showShop = true }: { creatorId: string; name: string; username: string | null; signedIn: boolean; loginBack: string; showShop?: boolean }) {
  const first = name.split(" ")[0] || name;
  const [coins, setCoins] = useState<number>(DEFAULT_COFFEE);
  const [stats, setStats] = useState<{ supporters30: number; shop: number } | null>(null);
  const [coffee, setCoffee] = useState(false);
  const [shop, setShop] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`/api/support/summary?userId=${creatorId}`).then((r) => (r.ok ? r.json() : null)).then((d) => alive && d && setStats(d)).catch(() => undefined);
    return () => { alive = false; };
  }, [creatorId]);
  const login = `/login?redirect=${encodeURIComponent(loginBack)}`;
  const shopCount = stats?.shop ?? 0;
  return (
    <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5" data-testid="support-card">
      <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Coffee className="w-4 h-4 text-amber-600" aria-hidden="true" />Support {first}</p>
      <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 flex items-center gap-1" data-testid="support-proof">
        <Users className="w-3 h-3" aria-hidden="true" />
        {stats && stats.supporters30 > 0 ? `${stats.supporters30} ${stats.supporters30 === 1 ? "person" : "people"} bought ${first} a coffee this month` : `Be the first to buy ${first} a coffee this month`}
      </p>
      <div className="grid grid-cols-3 gap-2 mt-3" role="radiogroup" aria-label="Coffee size">
        {COFFEES.map((c) => (
          <button key={c.coins} type="button" role="radio" aria-checked={coins === c.coins} onClick={() => setCoins(c.coins)} className={`text-center text-sm font-bold rounded-lg border py-2 ${coins === c.coins ? "border-amber-400 bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-300" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{cups(c.coins)} {c.label}</button>
        ))}
      </div>
      <div className="flex gap-2 mt-3">
        {signedIn
          ? <button type="button" onClick={() => setCoffee(true)} className="flex-1 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-full py-2" data-testid="support-coffee">Buy {first} a coffee</button>
          : <Link href={login} className="flex-1 text-center text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-full py-2" data-testid="support-coffee">Buy {first} a coffee</Link>}
        {showShop && shopCount > 0 && (signedIn
          ? <button type="button" onClick={() => setShop(true)} className="flex-1 text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 rounded-full py-2 inline-flex items-center justify-center gap-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20" data-testid="support-shop"><ShoppingBag className="w-4 h-4" aria-hidden="true" />Shop · {shopCount}</button>
          : username ? <Link href={`/u/${username}`} className="flex-1 text-sm font-bold border border-emerald-600 text-emerald-700 rounded-full py-2 inline-flex items-center justify-center gap-1" data-testid="support-shop"><ShoppingBag className="w-4 h-4" aria-hidden="true" />Shop · {shopCount}</Link> : null)}
      </div>
      <p className="text-[10px] text-gray-400 mt-2">Paid with GRID coins. {first} keeps 70%.</p>
      <CoffeeDialog open={coffee} onClose={() => setCoffee(false)} creatorId={creatorId} creatorName={name} targetType="profile" targetId={creatorId} initialCoins={coins} />
      {shop && <ShopPanel userId={creatorId} name={name} onClose={() => setShop(false)} />}
    </section>
  );
}
