import { redirect } from "next/navigation";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { KIND_LABEL, caseRef, outcomeText, reasonLabel, timeLeft, addWorkingDays, GRID_DECIDE_WORKING_DAYS } from "@/lib/problems/core";
import { queue } from "@/lib/problems/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Problem centre | GRID admin" };

const STATUS: Record<string, string> = { awaiting_seller: "Waiting for seller", awaiting_buyer: "Waiting for buyer (offer)", under_review: "Needs a decision", resolved: "Resolved", closed: "Closed" };
const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;

export default async function AdminProblemsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter } = await searchParams;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect("/login?redirect=/admin/problems");
  if (!(await isAdmin(user.id))) redirect("/unauthorized");
  const f = filter === "review" || filter === "all" ? filter : "open";
  const q = await queue(f);
  const deadline = (c: (typeof q.cases)[number]) => {
    if (c.status === "under_review") { const due = new Date(addWorkingDays(Date.parse(c.escalated_at ?? c.updated_at), GRID_DECIDE_WORKING_DAYS)).toISOString(); const t = timeLeft(due)!; return { text: t.overdue ? `Decide: ${t.text}` : `Decide in ${t.text.replace(" left", "")}`, tone: t.overdue ? "red" : "amber" }; }
    if (c.status === "awaiting_seller") { const t = timeLeft(c.seller_due_at)!; return { text: t.text, tone: t.overdue ? "red" : "gray" }; }
    if (c.status === "awaiting_buyer") { const t = timeLeft(c.buyer_due_at); return { text: t?.text ?? "", tone: "gray" }; }
    return { text: outcomeText(c), tone: "emerald" };
  };
  const tab = (id: string, label: string) => <Link href={id === "open" ? "/admin/problems" : `/admin/problems?filter=${id}`} className={`rounded-full px-3 py-1.5 text-sm font-bold ${f === id ? "bg-emerald-600 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{label}</Link>;
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-10 px-4">
      <div className="max-w-5xl mx-auto">
        <Link href="/admin" className="text-sm text-gray-500">&larr; Admin</Link>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-1">Problem centre</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1">Cases needing a decision come first. Targets: the seller replies within 24 hours; GRID decides within {GRID_DECIDE_WORKING_DAYS} working days of escalation (10 days at most, then mediation).</p>
        <div className="mt-4 flex gap-2">{tab("open", "Open")}{tab("review", "Needs a decision")}{tab("all", "All")}</div>
        {!q.ready ? <p className="mt-6 text-gray-600">The Problem centre isn&apos;t set up yet (run the SQL migration).</p> : !q.cases.length ? <p className="mt-6 text-gray-600 dark:text-gray-400">No cases here.</p> : (
          <div className="mt-5 bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden" data-testid="admin-queue">
            <div className="hidden md:grid grid-cols-12 bg-gray-50 dark:bg-zinc-800 px-4 py-2 text-xs font-bold uppercase text-gray-500"><span className="col-span-2">Case</span><span className="col-span-4">Order</span><span className="col-span-2">Reason</span><span className="col-span-2">Status</span><span className="col-span-2 text-right">Deadline</span></div>
            {q.cases.map((c) => {
              const d = deadline(c);
              return (
                <Link key={c.id} href={`/admin/problems/${caseRef(c.case_no)}`} className="grid grid-cols-2 md:grid-cols-12 gap-1 items-center px-4 py-3 border-t border-gray-100 dark:border-zinc-800 text-sm hover:bg-gray-50 dark:hover:bg-zinc-800">
                  <b className="md:col-span-2">{caseRef(c.case_no)}</b>
                  <span className="md:col-span-4 truncate">{KIND_LABEL[c.order_kind]} · {c.title} · {gbp(c.amount_pence)}</span>
                  <span className="md:col-span-2 text-gray-600 dark:text-gray-400">{reasonLabel(c.reason)}</span>
                  <span className="md:col-span-2">{STATUS[c.status] ?? c.status}</span>
                  <span className={`md:col-span-2 md:text-right font-bold ${d.tone === "red" ? "text-red-600" : d.tone === "amber" ? "text-amber-700" : d.tone === "emerald" ? "text-emerald-700" : "text-gray-600 dark:text-gray-400"}`}>{d.text}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
