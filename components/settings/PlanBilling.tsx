"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, CreditCard, FileText, Heart, Star, Wallet } from "lucide-react";
import { useMe } from "@/lib/hooks/useMe";
import { goToProCheckout, openBillingPortal } from "@/lib/hooks/useProStatus";
import ConfirmPlanChange, { ScheduledPlanChange } from "@/components/billing/ConfirmPlanChange";
import PlanCard from "@/components/trust/PlanCard";

export type PlanRow = { label: string; free: string; pro: string; premium: string };
type Prices = { pro: { month: number; year: number }; premium: { month: number; year: number } };
type Sub = { id: string; entity_type: string; entity_id: string; tier: { name: string; price_monthly: number } | null };

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const pounds = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;
const NAV = [["Account", "/settings/account"], ["Notifications", "/settings/notifications"], ["Privacy", "/settings/privacy"], ["Payments", "/settings/payments"], ["Plan & billing", "/settings/subscriptions"]];

/** Plan & billing: your plan, an honest comparison, card and receipts, and club memberships. */
export default function PlanBilling({ rows, prices }: { rows: PlanRow[]; prices: Prices }) {
  const { me } = useMe();
  const tier = me?.pro?.active ? me.pro.tier : "free";
  const [billing, setBilling] = useState<"month" | "year">("month");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [confirm, setConfirm] = useState<"pro" | "premium" | null>(null);
  const [changed, setChanged] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch("/api/me/subscriptions", { credentials: "include" }).then((r) => (r.ok ? r.json() : { subscriptions: [] })).catch(() => ({ subscriptions: [] }))
      .then((d) => alive && setSubs((d.subscriptions as Sub[]) ?? []));
    return () => { alive = false; };
  }, []);

  async function go(plan: "pro" | "premium") {
    setMsg("");
    // Paid members see exactly what switching costs before anything changes.
    if (tier !== "free") return setConfirm(plan);
    setBusy(plan);
    const err = await goToProCheckout(plan, billing);
    setBusy(null);
    if (err) setMsg(err);
  }
  async function portal() {
    setBusy("portal"); setMsg("");
    const err = await openBillingPortal();
    setBusy(null);
    if (err) setMsg(tier === "free" ? "You don't have a card saved with GRID yet. It's added when you upgrade." : err);
  }
  const price = (p: "pro" | "premium") => (billing === "year" ? `${pounds(prices[p].year)} / year` : `${pounds(prices[p].month)} / month`);
  const saveYear = prices.premium.month * 12 - prices.premium.year;
  const cta = (p: "pro" | "premium") => {
    if (tier === p) return <span className="text-xs text-gray-500">Current</span>;
    const cls = p === "premium" ? "bg-amber-500 hover:bg-amber-600" : "bg-emerald-600 hover:bg-emerald-700";
    return <button onClick={() => go(p)} disabled={!!busy} className={`text-xs font-bold ${cls} disabled:opacity-50 text-white px-3 py-1.5 rounded-full`}>{busy === p ? "Opening…" : tier !== "free" ? `Switch to ${p === "pro" ? "Pro" : "Premium"}` : `Get ${p === "pro" ? "Pro" : "Premium"}`}</button>;
  };

  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1280px] px-4 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3">
          <nav aria-label="Settings" className={`${card} p-3`}>
            <p className="px-2 py-1 text-xs font-bold text-gray-500 uppercase tracking-wider">Settings</p>
            <ul>{NAV.map(([t, h]) => <li key={h}><Link href={h} aria-current={h === "/settings/subscriptions" ? "page" : undefined} className={`block px-2 py-2 rounded-lg text-sm font-semibold ${h === "/settings/subscriptions" ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800"}`}>{t}</Link></li>)}</ul>
          </nav>
        </aside>

        <main className="col-span-12 lg:col-span-6 space-y-4">
          <section className={`${card} p-5`} aria-labelledby="pb-h">
            <h1 id="pb-h" className="text-2xl font-bold text-gray-900 dark:text-white">Plan &amp; billing</h1>
            <p className="text-sm text-gray-500">Your GRID plan, payments and receipts, and the clubs you support.</p>
            <div className="mt-4">
              <div className="mb-3"><ScheduledPlanChange refreshKey={changed} /></div>
              <PlanCard key={changed} empty={
                <div className="rounded-lg border border-gray-200 dark:border-zinc-700 p-4 flex flex-wrap items-center gap-4">
                  <span className="w-12 h-12 rounded-full bg-gray-100 dark:bg-zinc-800 grid place-items-center" aria-hidden="true"><Star className="w-6 h-6 text-gray-400" /></span>
                  <div className="flex-1 min-w-40"><p className="font-bold text-gray-900 dark:text-white">You&apos;re on Free</p><p className="text-xs text-gray-500">Upgrade any time. If you cancel, you keep your plan until the end of the period.</p></div>
                  <a href="#compare" className="text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-full">Upgrade</a>
                </div>} />
            </div>
          </section>

          <section id="compare" className={`${card} p-5 scroll-mt-20`} aria-labelledby="cmp-h">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="cmp-h" className="font-bold text-gray-900 dark:text-white">Compare plans</h2>
              <div role="group" aria-label="Billing period" className="text-xs rounded-full border border-gray-300 dark:border-zinc-700 overflow-hidden flex">
                <button onClick={() => setBilling("month")} aria-pressed={billing === "month"} className={`px-3 py-1 font-bold ${billing === "month" ? "bg-emerald-600 text-white" : ""}`}>Monthly</button>
                <button onClick={() => setBilling("year")} aria-pressed={billing === "year"} className={`px-3 py-1 font-bold ${billing === "year" ? "bg-emerald-600 text-white" : ""}`}>Yearly · 2 months free</button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm mt-3 min-w-[480px]">
                <thead><tr className="text-left">
                  <th className="py-2"><span className="sr-only">Feature</span></th>
                  <th className="text-center px-2"><p className="font-bold">Free</p><p className="text-xs text-gray-500 font-normal">£0</p></th>
                  <th className="text-center px-2"><p className="font-bold text-emerald-700 dark:text-emerald-400">Pro</p><p className="text-xs text-gray-500 font-normal">{price("pro")}</p></th>
                  <th className="text-center px-2 bg-amber-50 dark:bg-amber-900/20 rounded-t-lg"><p className="font-bold text-amber-700 dark:text-amber-400">Premium</p><p className="text-xs text-gray-500 font-normal">{price("premium")}</p><p className="text-[10px] font-bold text-amber-700 dark:text-amber-400">Best for businesses</p></th>
                </tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label} className="border-t border-gray-100 dark:border-zinc-800">
                      <td className="py-2 text-gray-700 dark:text-gray-300">{r.label}</td>
                      <td className="text-center">{r.free}</td><td className="text-center">{r.pro}</td>
                      <td className="text-center bg-amber-50 dark:bg-amber-900/20 font-semibold">{r.premium}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-gray-100 dark:border-zinc-800">
                    <td />
                    <td className="py-3 text-center">{tier === "free" && <span className="text-xs text-gray-500">Current</span>}</td>
                    <td className="text-center">{cta("pro")}</td>
                    <td className="text-center bg-amber-50 dark:bg-amber-900/20 rounded-b-lg">{cta("premium")}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {msg && <p role="status" className="text-sm mt-2 text-gray-700 dark:text-gray-300">{msg}</p>}
            {confirm && <ConfirmPlanChange plan={confirm} onClose={() => setConfirm(null)} onDone={(m) => { setConfirm(null); setMsg(m); setChanged((n) => n + 1); }} />}
            <p className="text-xs text-gray-500 mt-2">This table comes straight from GRID&apos;s plan settings. <Link href="/pro" className="font-semibold text-emerald-700 hover:underline">See everything each plan includes</Link></p>
          </section>

          <section className={`${card} p-5`} aria-labelledby="pr-h">
            <h2 id="pr-h" className="font-bold text-gray-900 dark:text-white">Payments &amp; receipts</h2>
            <div className="grid sm:grid-cols-2 gap-3 mt-3">
              <button onClick={portal} disabled={!!busy} className="text-left rounded-lg border border-gray-200 dark:border-zinc-700 p-3 hover:border-emerald-500 disabled:opacity-60">
                <CreditCard className="w-4 h-4 text-emerald-600" aria-hidden="true" /><span className="block text-sm font-bold mt-1">{busy === "portal" ? "Opening…" : "Card and plan receipts"}</span><span className="block text-xs text-gray-500">Change your card, download invoices (Stripe)</span>
              </button>
              <Link href="/orders" className="rounded-lg border border-gray-200 dark:border-zinc-700 p-3 hover:border-emerald-500">
                <FileText className="w-4 h-4 text-emerald-600" aria-hidden="true" /><span className="block text-sm font-bold mt-1">Orders and bookings</span><span className="block text-xs text-gray-500">Receipts for gear, services, tickets and bookings</span>
              </Link>
            </div>
          </section>

          <section className={`${card} p-5`} aria-labelledby="cl-h">
            <h2 id="cl-h" className="font-bold text-gray-900 dark:text-white">Club memberships</h2>
            <p className="text-sm text-gray-500">Artists&apos; clubs you pay for each month.</p>
            {!subs ? <p className="text-sm text-gray-500 mt-3">Loading…</p> : subs.length === 0 ? (
              <div className="mt-3 rounded-lg bg-gray-50 dark:bg-zinc-800/50 p-5 text-center">
                <Heart className="w-5 h-5 text-emerald-600 mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold mt-1">You haven&apos;t joined any clubs yet.</p>
                <p className="text-xs text-gray-500">Get early tickets, exclusive tracks and members-only posts from artists you love.</p>
                <Link href="/discover" className="mt-3 inline-block text-xs font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 rounded-full hover:bg-emerald-50">Discover artists</Link>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-gray-100 dark:divide-zinc-800">{subs.map((s) => (
                <li key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0"><p className="text-[11px] font-bold uppercase text-gray-500">{s.entity_type}</p><p className="font-bold capitalize truncate">{s.entity_id.replace(/-/g, " ")}</p>{s.tier?.name && <p className="text-xs text-gray-500">{s.tier.name}</p>}</div>
                  <div className="text-right shrink-0">{s.tier && <p className="font-bold">£{s.tier.price_monthly}/mo</p>}<span className="text-xs font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">Active</span></div>
                </li>
              ))}</ul>
            )}
          </section>
        </main>

        <aside className="col-span-12 lg:col-span-3 space-y-3">
          {tier !== "premium" && saveYear > 0 && (
            <div className={`${card} p-4 border-amber-300 dark:border-amber-800`}>
              <p className="text-xs font-bold uppercase text-amber-700 dark:text-amber-400">Save {pounds(saveYear)} a year</p>
              <p className="font-bold text-sm mt-1">Premium yearly: {pounds(prices.premium.year)}</p>
              <p className="text-xs text-gray-500">Instead of {pounds(prices.premium.month * 12)} paying monthly.</p>
              {tier === "free" ? <button onClick={() => { setBilling("year"); goToProCheckout("premium", "year").then((e) => e && setMsg(e)); }} className="mt-2 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-full">Go yearly</button>
                : <a href="#compare" className="mt-2 inline-block text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-full">Compare plans</a>}
            </div>
          )}
          <Link href="/payments" className={`${card} p-4 block hover:border-emerald-500`}>
            <Wallet className="w-4 h-4 text-emerald-600" aria-hidden="true" /><span className="block font-bold text-sm mt-1">Money you&apos;ve earned</span>
            <span className="block text-xs text-gray-500">Sales, bookings and tips, and when they&apos;re paid out.</span><span className="block text-xs font-bold text-emerald-700 mt-2">Open payouts →</span>
          </Link>
          <Link href="/business/admin?tab=billing" className={`${card} p-4 block hover:border-emerald-500`}>
            <Building2 className="w-4 h-4 text-emerald-600" aria-hidden="true" /><span className="block font-bold text-sm mt-1">Running a business?</span>
            <span className="block text-xs text-gray-500">Team spending, approvals and a spreadsheet for your accountant.</span><span className="block text-xs font-bold text-emerald-700 mt-2">Admin Center →</span>
          </Link>
        </aside>
      </div>
    </div>
  );
}
