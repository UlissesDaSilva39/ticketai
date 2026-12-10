import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { caseRef, isOpen, parseCaseRef } from "@/lib/problems/core";
import { caseView } from "@/lib/problems/server";
import { Timeline, Tracker } from "@/components/problems/CaseView";
import DecidePanel from "@/components/problems/DecidePanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Case | GRID admin" };

const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;

export default async function AdminCasePage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect(`/login?redirect=/admin/problems/${ref}`);
  if (!(await isAdmin(user.id))) redirect("/unauthorized");
  const no = parseCaseRef(ref);
  const d = no ? await caseView(no, user.id, true) : null;
  if (!d) notFound();
  const v = JSON.parse(JSON.stringify({ ...d, role: "grid" }));
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        <Link href="/admin/problems" className="text-sm text-gray-500">&larr; Problem centre</Link>
        <div className="mt-2 grid md:grid-cols-[1fr_340px] gap-5">
          <div className="space-y-4">
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5">
              <p className="text-xs font-bold text-gray-500">CASE {caseRef(d.c.case_no)} · {d.c.title} · {gbp(d.c.amount_pence)}</p>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Buyer: <b>{d.buyerName}</b> · Seller: <b>{d.sellerName}</b> · {d.outcome}</p>
              <div className="mt-4"><Tracker c={v.c} /></div>
            </div>
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5"><h2 className="font-bold mb-3">Timeline</h2><Timeline d={v} /></div>
          </div>
          <DecidePanel caseNo={d.c.case_no} amountPence={d.c.amount_pence} open={isOpen(d.c.status)} />
        </div>
      </div>
    </div>
  );
}
