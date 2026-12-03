import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth/require-admin";
import { orderStage, type HeldOrder } from "@/lib/gear/catalog";
import GearOrderAdmin from "./GearOrderAdmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gear orders | GRID admin" };

export default async function AdminGearPage() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect("/login?redirect=/admin/gear");
  if (!(await isAdmin(user.id))) redirect("/unauthorized");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("marketplace_orders")
    .select("id, listing_id, buyer_id, seller_id, status, held, delivery_method, paid_at, shipped_at, carrier, tracking, received_at, release_at, released_at, problem, problem_at, refunded_at, total_pence, amount_pence, fee_pence")
    .eq("held", true)
    .eq("status", "paid")
    .is("released_at", null)
    .order("problem_at", { ascending: false, nullsFirst: false })
    .limit(200);
  const orders = data ?? [];
  const ids = [...new Set(orders.flatMap((o) => [o.buyer_id, o.seller_id]))];
  const [{ data: people }, { data: listings }] = await Promise.all([
    ids.length ? admin.from("profiles").select("id, full_name, username").in("id", ids) : Promise.resolve({ data: [] }),
    orders.length ? admin.from("marketplace_listings").select("id, title").in("id", orders.map((o) => o.listing_id)) : Promise.resolve({ data: [] }),
  ]);
  const name = new Map((people ?? []).map((p) => [p.id, (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username) || "member"]));
  const title = new Map((listings ?? []).map((l) => [l.id, l.title]));
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5";
  const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Gear orders</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">Gear payments GRID is holding. Orders with a reported problem are first: release the payment to the seller or refund the buyer.</p>
        </div>
        {error ? <p className={`${card} text-gray-600`}>Gear isn&apos;t set up yet. Run supabase/migrations/20261215000000_gear.sql.</p> : orders.length === 0 ? <p className={`${card} text-gray-600`}>No gear payments on hold.</p> : (
          <ul className="space-y-3">
            {orders.map((o) => (
              <li key={o.id} className={card}>
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-bold text-gray-900 dark:text-white">{title.get(o.listing_id) ?? "Gear"} <span className="font-normal text-gray-500">· {gbp(o.total_pence)} paid · seller gets {gbp(o.amount_pence)}</span></p>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${o.problem_at ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-700"}`}>{orderStage(o as HeldOrder)}</span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Buyer {name.get(o.buyer_id)} · Seller {name.get(o.seller_id)} · {o.delivery_method}{o.tracking ? ` · ${o.carrier} ${o.tracking}` : ""}</p>
                {o.problem && <p className="mt-2 text-sm rounded-lg bg-red-50 dark:bg-red-950/40 p-3 text-red-900 dark:text-red-200"><b>Problem:</b> {o.problem}</p>}
                {o.problem_at && <GearOrderAdmin id={o.id} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
