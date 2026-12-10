import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert, Star } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { loadOrders, loadProblems, type OrderKind } from "@/lib/orders/hub";
import OrderRow from "./OrderRow";
import { toReview } from "@/lib/reviews/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "My orders | GRID" };

const FILTERS: { id: "" | OrderKind; label: string }[] = [
  { id: "", label: "All" }, { id: "ticket", label: "Tickets" }, { id: "gear", label: "Gear" }, { id: "digital", label: "Downloads & merch" }, { id: "service", label: "Services" },
];

export default async function MyOrdersPage({ searchParams }: { searchParams: Promise<{ side?: string; type?: string }> }) {
  const sp = await searchParams;
  const side = sp.side === "selling" ? "selling" : "buying";
  const type = FILTERS.find((f) => f.id === sp.type)?.id ?? "";
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/orders");
  const [all, problems, reviewTodo] = await Promise.all([loadOrders(user.id, side), loadProblems(user.id), toReview(user.id).catch(() => [])]);
  const list = type ? all.filter((o) => o.kind === type) : all;
  const openProblems = problems.filter((o) => o.problem?.open).length; // buying and selling
  const count = (k: string) => (k ? all.filter((o) => o.kind === k).length : all.length);
  const href = (s: string, t: string) => `/orders?${new URLSearchParams({ ...(s === "selling" ? { side: s } : {}), ...(t ? { type: t } : {}) })}`;
  const chip = (on: boolean) => `px-4 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap ${on ? "bg-emerald-600 text-white" : "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-emerald-500"}`;

  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-6 py-6 grid grid-cols-12 gap-6">
        <nav aria-label="Your library" className="col-span-12 lg:col-span-3 hidden lg:block"><Sidebar /></nav>
        <main className="col-span-12 lg:col-span-9 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: "var(--font-antonio)" }}>My orders</h1>
              <p className="text-sm text-gray-600 dark:text-gray-400">Everything you&apos;ve bought or sold on GRID, in one place.</p>
            </div>
            <Link href="/orders/problems" className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold border border-gray-300 dark:border-gray-700 hover:border-emerald-600"><ShieldAlert className="w-4 h-4 text-emerald-600" aria-hidden="true" />Problems &amp; disputes{openProblems ? <span className="ml-1 px-1.5 rounded-full bg-red-600 text-white text-xs">{openProblems}</span> : null}</Link>
          </div>
          <nav aria-label="Buying or selling" className="flex gap-2">
            <Link href={href("buying", type)} aria-current={side === "buying" ? "page" : undefined} className={chip(side === "buying")}>Buying</Link>
            <Link href={href("selling", type)} aria-current={side === "selling" ? "page" : undefined} className={chip(side === "selling")}>Selling</Link>
          </nav>
          <nav aria-label="Order type" className="flex gap-2 overflow-x-auto pb-1">
            {FILTERS.filter((f) => !(side === "selling" && f.id === "ticket")).map((f) => (
              <Link key={f.id || "all"} href={href(side, f.id)} aria-current={type === f.id ? "page" : undefined} className={`${chip(type === f.id)} !py-1 text-xs`}>{f.label} · {count(f.id)}</Link>
            ))}
          </nav>
          {reviewTodo.length > 0 && (
            <section aria-labelledby="todo-h" className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 px-5 py-4" data-testid="orders-to-review">
              <div className="flex items-center justify-between gap-3"><h2 id="todo-h" className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden="true" />To review ({reviewTodo.length})</h2><Link href="/reviews/mine" className="text-sm font-bold text-emerald-700 dark:text-emerald-400">See all</Link></div>
              <ul className="mt-2 space-y-2">
                {reviewTodo.slice(0, 3).map((o) => (
                  <li key={`${o.kind}-${o.id}-${o.direction}`} className="flex items-center justify-between gap-3 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 px-3 py-2 text-sm">
                    <span className="min-w-0 truncate"><b>{o.title}</b> <span className="text-gray-500">· {o.direction === "buyer_to_seller" ? o.otherName : `rate ${o.otherName} as a buyer`}</span></span>
                    <Link href={o.href} className="shrink-0 font-bold text-emerald-700 dark:text-emerald-400">{o.direction === "buyer_to_seller" ? "Review" : "Rate buyer"}</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-5">
            {list.length === 0 ? (
              <div className="py-12 text-center">
                <p className="font-bold text-gray-900 dark:text-white">{side === "buying" ? "No orders yet" : "No sales yet"}</p>
                <p className="text-sm text-gray-500 mt-1">{side === "buying" ? "Tickets, gear, downloads and services you buy on GRID will show here." : "When someone buys your gear, beats or services, the sale shows here."}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {side === "buying" ? (<><Link href="/whats-on" className="px-4 py-2 rounded-full text-sm font-bold bg-emerald-600 text-white">Find events</Link><Link href="/marketplace" className="px-4 py-2 rounded-full text-sm font-bold border border-emerald-600 text-emerald-700">Browse the Marketplace</Link></>)
                    : <Link href="/marketplace/gear/sell" className="px-4 py-2 rounded-full text-sm font-bold bg-emerald-600 text-white">Sell your gear</Link>}
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">{list.map((o) => <OrderRow key={`${o.kind}-${o.id}`} o={o} side={side} />)}</ul>
            )}
          </section>
          <p className="text-xs text-gray-500">To confirm delivery, report a problem or download again, open the order. Gear offers are in <Link href="/marketplace/orders?tab=offers" className="underline">Gear offers</Link>; selling dashboards are in <Link href="/seller" className="underline">Seller Dashboard</Link> and <Link href="/services/dashboard" className="underline">Services</Link>.</p>
        </main>
      </div>
    </div>
  );
}
