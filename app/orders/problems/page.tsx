import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, MessageSquare, ShieldCheck } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { kindLabel, loadProblems } from "@/lib/orders/hub";
import { gbp } from "../OrderRow";

export const dynamic = "force-dynamic";
export const metadata = { title: "Problems & disputes | GRID" };

const when = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

export default async function ProblemsPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/orders/problems");
  const problems = await loadProblems(user.id);
  const open = problems.filter((p) => p.problem!.open);
  const closed = problems.filter((p) => !p.problem!.open);
  const card = "rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900";
  const steps = [
    { icon: AlertTriangle, t: "Report it on the order", d: "Open the order and choose “Report a problem”. Say what went wrong." },
    { icon: ShieldCheck, t: "The payment is frozen", d: "GRID holds the money so nobody is paid while we look at it." },
    { icon: MessageSquare, t: "We review both sides", d: "Usually within 2 working days. Keep talking in the order's messages." },
    { icon: CheckCircle2, t: "GRID decides", d: "Full refund, payment released, or a split. You both get the decision by email." },
  ];

  const Item = ({ p }: { p: (typeof problems)[number] }) => (
    <li className="py-4 flex items-start gap-3">
      <span className={`mt-0.5 w-9 h-9 shrink-0 rounded-full grid place-items-center ${p.problem!.open ? "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"}`} aria-hidden="true">{p.problem!.open ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}</span>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-gray-900 dark:text-white">{p.title} <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{kindLabel(p.kind)} · you were the {p.side === "buying" ? "buyer" : "seller"}</span></p>
        {p.problem!.text && <p className="text-sm text-gray-700 dark:text-gray-300 mt-0.5">&ldquo;{p.problem!.text}&rdquo;</p>}
        <p className="text-xs text-gray-500 mt-1">{p.problem!.open ? `Reported ${when(p.problem!.at)} · payment frozen while GRID reviews it` : p.problem!.outcome ? `Decision: ${p.problem!.outcome}` : "Resolved"}</p>
      </div>
      <div className="text-right shrink-0">
        <p className="font-bold tabular-nums">{gbp(p.amountPence)}</p>
        <Link href={p.href} className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Open order</Link>
      </div>
    </li>
  );

  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-6 py-6 grid grid-cols-12 gap-6">
        <nav aria-label="Your library" className="col-span-12 lg:col-span-3 hidden lg:block"><Sidebar /></nav>
        <main className="col-span-12 lg:col-span-9 space-y-4">
          <Link href="/orders" className="text-sm text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white">&larr; My orders</Link>
          <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: "var(--font-antonio)" }}>Problems &amp; disputes</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 -mt-2">Every problem on your orders, buying or selling, and where it&apos;s up to.</p>

          <section aria-labelledby="open-h" className={`${card} px-5 pt-4`}>
            <h2 id="open-h" className="font-bold text-gray-900 dark:text-white">Open <span className="text-gray-500 font-normal">({open.length})</span></h2>
            {open.length === 0 ? <p className="text-sm text-gray-500 py-4">No open problems. Good news.</p> : <ul className="divide-y divide-gray-100 dark:divide-gray-800">{open.map((p) => <Item key={`${p.kind}-${p.id}`} p={p} />)}</ul>}
          </section>
          {closed.length > 0 && (
            <section aria-labelledby="closed-h" className={`${card} px-5 pt-4`}>
              <h2 id="closed-h" className="font-bold text-gray-900 dark:text-white">Resolved <span className="text-gray-500 font-normal">({closed.length})</span></h2>
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">{closed.map((p) => <Item key={`${p.kind}-${p.id}`} p={p} />)}</ul>
            </section>
          )}

          <section aria-labelledby="how-h" className={`${card} p-5`}>
            <h2 id="how-h" className="font-bold text-gray-900 dark:text-white">How GRID sorts out a problem</h2>
            <ol className="mt-3 grid sm:grid-cols-2 gap-3">
              {steps.map((s, i) => (
                <li key={s.t} className="flex gap-3 rounded-xl bg-gray-50 dark:bg-gray-950 p-3">
                  <s.icon className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div><p className="text-sm font-bold text-gray-900 dark:text-white">{i + 1}. {s.t}</p><p className="text-xs text-gray-600 dark:text-gray-400">{s.d}</p></div>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-gray-500">Gear and services are covered by payment protection. For a ticket problem, contact the event organiser first, then <Link href="/contact" className="underline">contact us</Link>. Full rules: <Link href="/refund-policy" className="underline">Refund Policy</Link>.</p>
          </section>
        </main>
      </div>
    </div>
  );
}
