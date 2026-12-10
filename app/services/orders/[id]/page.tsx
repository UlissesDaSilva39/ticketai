import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { caseRef } from "@/lib/problems/core";
import OrderView from "./OrderView";

export const metadata = { title: "Order | GRID Services" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // A Problem centre case on this order: show a link to it (buyer and seller only).
  let caseNo: number | null = null;
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    const { data: { user } } = await (await createServerSupabase()).auth.getUser();
    if (user) {
      const { data } = await createAdminClient().from("problem_cases").select("case_no").eq("order_kind", "service").eq("order_id", id).or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`).order("created_at", { ascending: false }).limit(1);
      caseNo = (data?.[0]?.case_no as number | undefined) ?? null;
    }
  }
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-zinc-950" />}>
      {caseNo && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900 px-4 py-2 text-sm text-amber-900 dark:text-amber-200 text-center">
          <AlertTriangle className="w-4 h-4 inline -mt-0.5" aria-hidden="true" /> There&apos;s a problem case on this order. <Link href={`/problems/${caseRef(caseNo)}`} className="font-bold underline">View case {caseRef(caseNo)}</Link>
        </div>
      )}
      <OrderView id={id} />
    </Suspense>
  );
}
