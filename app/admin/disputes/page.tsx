import { redirect } from "next/navigation";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth/require-admin";
import { sellersById } from "@/lib/services/server";
import DisputeActions from "./DisputeActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Service disputes | GRID admin" };

export default async function DisputesPage() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/admin/disputes");
  if (!(await isAdmin(user.id))) redirect("/unauthorized");
  const admin = createAdminClient();
  const { data, error } = await admin.from("service_orders").select("id, title, kind, seller_id, buyer_id, total_pence, paid_pence, refunded_pence, dispute_reason, event_date, updated_at").eq("status", "disputed").order("updated_at", { ascending: true }).limit(100);
  const people = await sellersById((data ?? []).flatMap((o) => [o.seller_id, o.buyer_id]));
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-10 px-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Service disputes</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1">Reported orders. Payment is frozen until you decide. Read the order timeline first; every decision is logged there and both sides are notified.</p>
        {error ? <p className="mt-6 text-gray-600">Services aren&apos;t set up yet.</p> : !data?.length ? <p className="mt-6 text-gray-600 dark:text-gray-400">No open disputes.</p> : (
          <ul className="mt-6 space-y-4">
            {data.map((o) => (
              <li key={o.id} className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5">
                <div className="flex flex-wrap justify-between gap-2">
                  <Link href={`/services/orders/${o.id}`} className="font-bold text-gray-900 dark:text-white hover:underline">{o.title}</Link>
                  <span className="text-sm font-bold">Paid £{((o.paid_pence - o.refunded_pence) / 100).toFixed(2)}</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">Buyer {people.get(o.buyer_id)?.name} · Seller {people.get(o.seller_id)?.name} · {o.kind}{o.event_date ? ` · event ${o.event_date}` : ""} · reported {new Date(o.updated_at).toLocaleString("en-GB")}</p>
                <p className="mt-2 text-sm text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/40 rounded-lg p-3">{o.dispute_reason}</p>
                <DisputeActions id={o.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
