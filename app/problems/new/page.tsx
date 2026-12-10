import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { caseRef, isOpen, isOrderKind } from "@/lib/problems/core";
import { loadOrder } from "@/lib/problems/orders";
import { openCaseFor } from "@/lib/problems/server";
import ReportForm from "@/components/problems/ReportForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Report a problem | GRID" };

// /problems/new?kind=gear&id=<order id>
export default async function NewProblemPage({ searchParams }: { searchParams: Promise<{ kind?: string; id?: string }> }) {
  const { kind, id } = await searchParams;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/problems/new?kind=${kind ?? ""}&id=${id ?? ""}`)}`);
  const o = isOrderKind(kind) && id ? await loadOrder(kind, id) : null;
  const wrap = (body: React.ReactNode) => <div className="bg-gray-50 dark:bg-gray-950 min-h-[calc(100vh-56px)] px-4 py-8"><div className="mx-auto max-w-2xl">{body}</div></div>;
  if (!o || o.buyerId !== user.id) return wrap(<p className="text-gray-700 dark:text-gray-300">Order not found. <Link href="/orders" className="font-bold text-emerald-700">Back to my orders</Link></p>);
  const existing = await openCaseFor(o.kind, o.id);
  if (existing && isOpen(existing.status)) redirect(`/problems/${caseRef(existing.case_no)}`);
  if (o.blocked) return wrap(<div className="rounded-2xl border border-gray-200 bg-white dark:bg-zinc-900 dark:border-zinc-800 p-5"><p className="font-bold text-gray-900 dark:text-white">{o.title}</p><p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{o.blocked}</p><Link href="/contact" className="mt-3 inline-block text-sm font-bold text-emerald-700">Contact us</Link></div>);
  const { data: s } = await createAdminClient().from("profiles").select("full_name, username").eq("id", o.sellerId).maybeSingle();
  const sellerName = (s?.full_name && !String(s.full_name).includes("@") ? s.full_name : s?.username) || "the seller";
  return wrap(<ReportForm kind={o.kind} orderId={o.id} title={o.title} sellerName={sellerName} amountPence={o.refundablePence} backHref={o.buyerHref} />);
}
