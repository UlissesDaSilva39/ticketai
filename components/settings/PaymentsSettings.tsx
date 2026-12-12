"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Check, CreditCard, Download, Music2, Receipt, ShieldCheck, ShoppingBag, Ticket, Wallet, Wrench } from "lucide-react";
import SettingsShell, { settingsCard as card } from "./SettingsShell";
import { COIN_PACKS, formatGbp } from "@/lib/live/catalog";
import type { Purchase } from "@/lib/settings/core";

type Data = {
  coins: number; spentThisMonthPence: number; waitingPence: number;
  card: { brand: string; last4: string; exp: string } | null; hasCustomer: boolean;
  purchases: Purchase[]; payouts: "none" | "started" | "ready"; savings: { salesPence: number; savePence: number } | null;
};
const ICON: Record<Purchase["kind"], React.ReactNode> = {
  ticket: <Ticket className="w-4 h-4 text-indigo-600" />, gear: <ShoppingBag className="w-4 h-4 text-emerald-600" />, digital: <Download className="w-4 h-4 text-emerald-600" />,
  service: <Wrench className="w-4 h-4 text-teal-600" />, licence: <Music2 className="w-4 h-4 text-pink-600" />, coins: <Wallet className="w-4 h-4 text-amber-600" />, plan: <Receipt className="w-4 h-4 text-violet-600" />,
};
const LABEL: Record<Purchase["kind"], string> = { ticket: "Ticket", gear: "Gear", digital: "Download / merch", service: "Service", licence: "Licence", coins: "Coins", plan: "Plan" };
const brandName = (b: string) => ({ visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", unionpay: "UnionPay", jcb: "JCB", diners: "Diners" } as Record<string, string>)[b] ?? b.charAt(0).toUpperCase() + b.slice(1);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const btn = "text-xs font-bold rounded-full px-3 py-1.5 border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 hover:text-emerald-700 whitespace-nowrap disabled:opacity-60";

/** Settings → Payments: how you pay, your GRID coins, and every receipt in one place. */
export default function PaymentsSettings() {
  const [d, setD] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/settings/payments", { cache: "no-store", credentials: "include" }).then((r) => (r.ok ? r.json() : Promise.reject())).then(setD).catch(() => setFailed(true));
  }, []);
  async function go(url: string, body: unknown, key: string) {
    setBusy(key); setErr("");
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, credentials: "include", body: JSON.stringify(body) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    if (r?.ok && j?.url) return void window.location.assign(j.url);
    setBusy("");
    setErr(j?.error || "Something went wrong. Try again.");
  }
  const updateCard = () => go("/api/billing/portal", { returnTo: "/settings/payments" }, "card");
  const buyCoins = (packId: string) => go("/api/coins/checkout", { packId, returnTo: "/settings/payments" }, packId);
  const setupPayouts = () => go("/api/earnings/connect", {}, "payouts");

  const rail = d && (
    <>
      {d.waitingPence > 0 && d.payouts !== "ready" && (
        <div className={`${card} p-4`} data-testid="pay-getpaid">
          <p className="font-bold text-sm flex items-center gap-1 text-gray-900 dark:text-white"><Wallet className="w-4 h-4 text-emerald-600" aria-hidden="true" />Get paid on GRID</p>
          <p className="text-xs text-gray-500 mt-1">{formatGbp(d.waitingPence)} is waiting. {d.payouts === "started" ? "Finish your bank details with Stripe" : "Set up payouts with Stripe"} to withdraw (about 5 minutes).</p>
          <button type="button" onClick={setupPayouts} disabled={busy === "payouts"} className="mt-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-full disabled:opacity-60">{busy === "payouts" ? "Opening…" : d.payouts === "started" ? "Finish set-up" : "Set up payouts"}</button>
        </div>
      )}
      <div className={`${card} p-4`} data-testid="pay-protect">
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">How GRID protects you</p>
        <ul className="mt-2 space-y-1.5 text-xs text-gray-600 dark:text-gray-400">{["Money is held until you get your order", "Report a problem from My orders", "Full refund if it never arrives"].map((t) => <li key={t} className="flex gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />{t}</li>)}</ul>
        <Link href="/orders/problems" className="mt-2 inline-block text-xs font-bold text-emerald-700 dark:text-emerald-400">Problem with an order? →</Link>
      </div>
      {d.savings && d.savings.savePence >= 100 && (
        <Link href="/settings/subscriptions#compare" className={`${card} p-4 block border-amber-300 dark:border-amber-800 hover:border-amber-400`} data-testid="pay-savings">
          <p className="font-bold text-sm flex items-center gap-1 text-gray-900 dark:text-white"><Building2 className="w-4 h-4 text-amber-600" aria-hidden="true" />You&apos;d save {formatGbp(d.savings.savePence)} this year</p>
          <p className="text-xs text-gray-500">Premium lowers GRID&apos;s fee on your {formatGbp(d.savings.salesPence)} of sales.</p>
          <span className="mt-2 inline-block text-xs font-bold text-emerald-700 dark:text-emerald-400">See Premium →</span>
        </Link>
      )}
    </>
  );

  return (
    <SettingsShell active="/settings/payments" rail={rail}>
      <section className={`${card} p-5`} aria-labelledby="pay-h">
        <h1 id="pay-h" className="text-2xl font-bold text-gray-900 dark:text-white">Payments</h1>
        <p className="text-sm text-gray-500">How you pay on GRID, your coins, and every receipt in one place.</p>
        {failed && <p className="mt-4 text-sm text-red-600" role="alert">Couldn&apos;t load your payments. Refresh to try again.</p>}
        {!d && !failed && <div className="mt-4 h-20 rounded-lg bg-gray-100 dark:bg-zinc-800 animate-pulse" aria-label="Loading" />}
        {d && (
          <div className="grid grid-cols-3 gap-3 mt-4 text-center" data-testid="pay-summary">
            <div className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-3"><p className="text-lg font-bold text-gray-900 dark:text-white">{d.coins.toLocaleString("en-GB")}</p><p className="text-[11px] text-gray-500">GRID coins</p></div>
            <div className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-3"><p className="text-lg font-bold text-gray-900 dark:text-white">{formatGbp(d.spentThisMonthPence)}</p><p className="text-[11px] text-gray-500">Spent this month</p></div>
            <Link href="/payments" className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"><p className="text-lg font-bold text-gray-900 dark:text-white">{formatGbp(d.waitingPence)}</p><p className="text-[11px] text-gray-500">Waiting to be paid to you</p></Link>
          </div>
        )}
        {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
      </section>

      {d && (
        <>
          <section className={`${card} p-5`} aria-labelledby="card-h" data-testid="pay-card">
            <h2 id="card-h" className="font-bold text-gray-900 dark:text-white">Payment method</h2>
            <div className="mt-3 flex items-center gap-3 rounded-lg border border-gray-200 dark:border-zinc-700 p-3">
              <CreditCard className="w-6 h-6 text-gray-700 dark:text-gray-300 shrink-0" aria-hidden="true" />
              <div className="flex-1 min-w-0">
                {d.card ? <><p className="text-sm font-bold text-gray-900 dark:text-white">{brandName(d.card.brand)} •••• {d.card.last4}</p><p className="text-xs text-gray-500">Expires {d.card.exp} · used for your plan and purchases</p></>
                  : <><p className="text-sm font-bold text-gray-900 dark:text-white">No saved card</p><p className="text-xs text-gray-500">Your card is saved securely the first time you pay for a plan.</p></>}
              </div>
              {d.hasCustomer && <button type="button" onClick={updateCard} disabled={busy === "card"} className={btn}>{busy === "card" ? "Opening…" : d.card ? "Update card" : "Add card"}</button>}
            </div>
            <p className="text-[11px] text-gray-500 mt-2 flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-emerald-600" aria-hidden="true" />Cards are kept by Stripe. GRID never sees or stores your card number.</p>
          </section>

          <section className={`${card} p-5`} aria-labelledby="coins-h" data-testid="pay-coins">
            <div className="flex flex-wrap justify-between items-center gap-1"><h2 id="coins-h" className="font-bold text-gray-900 dark:text-white">GRID coins</h2><span className="text-xs text-gray-500">For tips, coffees and gifts in GRID LIVE</span></div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
              {COIN_PACKS.slice(0, 4).map((p) => (
                <button key={p.id} type="button" onClick={() => buyCoins(p.id)} disabled={!!busy} className={`rounded-xl border-2 p-2 text-center hover:border-emerald-500 disabled:opacity-60 ${p.label === "Most popular" ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                  <span className="block text-[9px] font-bold text-emerald-700 dark:text-emerald-400 uppercase h-3">{p.label}</span>
                  <span className="block font-bold text-gray-900 dark:text-white">{p.coins.toLocaleString("en-GB")}</span>
                  <span className="block text-xs text-white bg-emerald-600 rounded-full mt-1 py-0.5 font-bold">{busy === p.id ? "…" : formatGbp(p.pence)}</span>
                </button>
              ))}
            </div>
          </section>

          <section className={`${card} p-5`} aria-labelledby="buy-h" data-testid="pay-purchases">
            <div className="flex justify-between items-center"><h2 id="buy-h" className="font-bold text-gray-900 dark:text-white">Purchases &amp; receipts</h2><Link href="/orders" className="text-xs font-bold text-emerald-700 dark:text-emerald-400">All orders →</Link></div>
            {d.purchases.length === 0 ? (
              <p className="mt-3 text-sm text-gray-500">Nothing yet. Tickets, downloads, gear, services, licences and coins you buy will show here with their receipts.</p>
            ) : (
              <ul className="mt-1">
                {d.purchases.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2.5 border-t border-gray-100 dark:border-zinc-800 first:border-0" data-testid="purchase">
                    <span className="w-8 h-8 rounded-full bg-gray-50 dark:bg-zinc-800 grid place-items-center shrink-0" aria-hidden="true">{ICON[p.kind]}</span>
                    <div className="flex-1 min-w-0"><p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{p.title}</p><p className="text-xs text-gray-500">{LABEL[p.kind]} · {day(p.date)}{/refund/i.test(p.status) ? " · refunded" : ""}</p></div>
                    <span className="text-sm font-bold text-gray-900 dark:text-white whitespace-nowrap">{p.amountPence === null ? "" : formatGbp(p.amountPence)}</span>
                    {p.receiptUrl ? <a href={p.receiptUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-emerald-700 dark:text-emerald-400 font-bold">{p.kind === "plan" ? "Invoice" : "Receipt"}</a>
                      : p.href ? <Link href={p.href} className="text-xs text-emerald-700 dark:text-emerald-400 font-bold">Details</Link> : <span className="w-10" />}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </SettingsShell>
  );
}
