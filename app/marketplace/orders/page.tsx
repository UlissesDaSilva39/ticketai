import Link from "next/link";
import { redirect } from "next/navigation";
import { Package } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { effectiveRelease, orderActions, orderStage, type HeldOrder } from "@/lib/gear/catalog";
import { sellerName } from "@/lib/gear/server";
import OrderActions from "./OrderActions";
import ConfirmReturn from "./ConfirmReturn";
import OffersPanel from "./OffersPanel";
import { caseRef } from "@/lib/problems/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "My gear orders | GRID Marketplace" };

type Row = HeldOrder & { id: string; listing_id: string; buyer_id: string; seller_id: string; total_pence: number; amount_pence: number; fee_pence: number; shipping_pence: number; carrier: string | null; tracking: string | null; problem: string | null; shipping: { name?: string; address?: Record<string, string> } | null; created_at: string };
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

export default async function GearOrdersPage({ searchParams }: { searchParams: Promise<{ tab?: string; purchase?: string; session_id?: string }> }) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect("/login?redirect=/marketplace/orders");
  const sp = await searchParams;
  const tab = sp.tab === "selling" ? "selling" : sp.tab === "offers" ? "offers" : "buying";
  const admin = createAdminClient();
  if (tab === "offers") return <OffersPanel userId={user.id} />;
  const { data, error } = await admin
    .from("marketplace_orders")
    .select("id, listing_id, buyer_id, seller_id, status, held, delivery_method, paid_at, shipped_at, received_at, release_at, released_at, problem_at, refunded_at, total_pence, amount_pence, fee_pence, shipping_pence, carrier, tracking, problem, shipping, created_at")
    .eq(tab === "buying" ? "buyer_id" : "seller_id", user.id)
    .eq("held", true)
    .in("status", ["paid", "refunded"])
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data ?? []) as unknown as Row[];
  const listingIds = [...new Set(rows.map((r) => r.listing_id))];
  const others = [...new Set(rows.map((r) => (tab === "buying" ? r.seller_id : r.buyer_id)))];
  const [{ data: listings }, { data: people }] = await Promise.all([
    listingIds.length ? admin.from("marketplace_listings").select("id, title, cover_url").in("id", listingIds) : Promise.resolve({ data: [] }),
    others.length ? admin.from("profiles").select("id, full_name, username").in("id", others) : Promise.resolve({ data: [] }),
  ]);
  const L = new Map((listings ?? []).map((l) => [l.id, l]));
  // Problem centre cases on these orders (for "View case").
  const { data: caseRows } = rows.length ? await admin.from("problem_cases").select("order_id, case_no").eq("order_kind", "gear").in("order_id", rows.map((r) => r.id)) : { data: [] };
  const caseOf = new Map((caseRows ?? []).map((c) => [c.order_id as string, c.case_no as number]));
  const P = new Map((people ?? []).map((p) => [p.id, sellerName(p)]));
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";
  const chip = (on: boolean) => `px-4 py-2 rounded-full text-sm font-semibold border ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`;

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen pb-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-5">
        {sp.purchase === "success" && sp.session_id && <ConfirmReturn sessionId={sp.session_id} />}
        <section className={`${card} p-6`}>
          <h1 className="font-bold text-gray-900 dark:text-white text-2xl flex items-center gap-2"><Package className="w-6 h-6 text-emerald-600" aria-hidden="true" /> My gear orders</h1>
          <p className="text-sm text-gray-500 mt-1">GRID holds the payment until the buyer has the gear. Sellers: send it with tracking and mark it as sent.</p>
          <nav className="mt-4 flex gap-2" aria-label="Orders">
            <Link href="/marketplace/orders" aria-current={tab === "buying" ? "page" : undefined} className={chip(tab === "buying")}>Buying</Link>
            <Link href="/marketplace/orders?tab=selling" aria-current={tab === "selling" ? "page" : undefined} className={chip(tab === "selling")}>Selling</Link>
            <Link href="/marketplace/orders?tab=offers" className={chip(false)}>Offers</Link>
          </nav>
        </section>
        {error ? (
          <p className={`${card} p-8 text-center text-gray-600 dark:text-gray-400`}>Gear orders are being set up. Please check back soon.</p>
        ) : rows.length === 0 ? (
          <section className={`${card} p-8 text-center`}>
            <p className="font-bold text-gray-900 dark:text-white">{tab === "buying" ? "You haven't bought any gear yet" : "You haven't sold any gear yet"}</p>
            <Link href={tab === "buying" ? "/marketplace" : "/marketplace/gear/sell"} className="mt-4 inline-block px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">{tab === "buying" ? "Browse gear" : "Sell your gear"}</Link>
          </section>
        ) : (
          <ul className="space-y-3">
            {rows.map((o) => {
              const l = L.get(o.listing_id);
              const role = tab === "buying" ? "buyer" : "seller";
              const released = effectiveRelease(o);
              const addr = o.shipping?.address;
              return (
                <li key={o.id} className={`${card} p-4`}>
                  <div className="flex gap-3">
                    {l?.cover_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.cover_url} alt="" className="w-20 h-20 rounded-xl object-cover flex-none" />
                    ) : <span className="w-20 h-20 rounded-xl bg-zinc-800 flex-none" aria-hidden="true" />}
                    <div className="min-w-0 flex-1">
                      <Link href={`/marketplace/gear/${o.listing_id}`} className="font-bold text-gray-900 dark:text-white hover:text-emerald-700">{l?.title ?? "Gear"}</Link>
                      <p className="text-xs text-gray-500">{tab === "buying" ? `From ${P.get(o.seller_id)}` : `To ${P.get(o.buyer_id)}`} · {day(o.paid_at ?? o.created_at)} · {o.delivery_method === "collection" ? "Collection" : "Delivery"}</p>
                      <p className="mt-1 text-sm font-semibold text-gray-800 dark:text-gray-200">{orderStage(o)}</p>
                      <p className="text-xs text-gray-600 dark:text-gray-400">
                        {role === "buyer" ? `Paid ${gbp(o.total_pence)}` : `You receive ${gbp(o.amount_pence)} (GRID fee ${gbp(o.fee_pence)})`}
                        {o.tracking ? ` · ${o.carrier}: ${o.tracking}` : ""}
                        {!released && o.release_at && !o.problem_at && o.status === "paid" ? ` · Payment released ${day(o.release_at)} unless a problem is reported` : ""}
                      </p>
                      {role === "seller" && o.delivery_method === "delivery" && addr && !o.shipped_at && o.status === "paid" && (
                        <p className="mt-2 text-xs rounded-lg bg-gray-50 dark:bg-zinc-800 p-2 text-gray-700 dark:text-gray-300"><b>Send to:</b> {[o.shipping?.name, addr.line1, addr.line2, addr.city, addr.postal_code].filter(Boolean).join(", ")}</p>
                      )}
                      {o.problem && <p className="mt-2 text-xs rounded-lg bg-amber-50 dark:bg-amber-950/40 p-2 text-amber-900 dark:text-amber-200">{o.problem}</p>}
                      {caseOf.has(o.id) && <Link href={`/problems/${caseRef(caseOf.get(o.id)!)}`} className="mt-2 inline-block text-xs font-bold text-emerald-700 dark:text-emerald-400">View case {caseRef(caseOf.get(o.id)!)} →</Link>}
                    </div>
                  </div>
                  <OrderActions id={o.id} role={role} can={orderActions(o, role) as unknown as Record<string, boolean>} otherId={role === "buyer" ? o.seller_id : o.buyer_id} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
