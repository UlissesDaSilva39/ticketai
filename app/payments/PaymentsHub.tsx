"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Disc3, Layers, ArrowDownLeft, ArrowUpRight, Check, ChevronDown, Clock, Crown, HandCoins, Headphones, Landmark, Radio, ShieldCheck, ShoppingBag, Stamp, TrendingUp, Wallet } from "lucide-react";
import { gbp } from "@/lib/posts/shop";
import type { FeeSavings, HeldItem } from "@/lib/payments/hub";

type Source = "marketplace" | "licensing" | "live" | "reviews" | "tips" | "backstage" | "services" | "remix" | "compose";
type Earnings = {
  balance: { totalPence: number; pendingPence: number; availablePence: number; nextClearAt: string | null; thisMonthPence: number; lastMonthPence: number; bySource: Record<Source, number> };
  payouts: { id: string; amount_pence: number; status: string; created_at: string; paid_at: string | null }[];
  recent: { id: string; amount_pence: number; paid_at: string | null; source?: Source }[];
  account: { connected: boolean; payoutsEnabled: boolean; detailsSubmitted: boolean };
  minPayoutPence: number;
};

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const SOURCE_LABEL: Record<Source, string> = { marketplace: "Marketplace sale", licensing: "Licence sold", live: "GRID Sessions & live", reviews: "Paid review", tips: "Tip", backstage: "Backstage membership", services: "Service order", remix: "Remix stems sold", compose: "Compose Room part" };
// Ways to earn, shown only for the ones this member hasn't earned from yet.
const WAYS: { id: Source; Icon: typeof Wallet; title: string; sub: string; cta: string; href: string }[] = [
  { id: "services", Icon: Headphones, title: "Offer a service", sub: "Mixing, DJ sets, vocals: people book and pay you safely", cta: "Create a service", href: "/services/new" },
  { id: "live", Icon: Radio, title: "Host a paid Session", sub: "Sell tickets to a live masterclass. Keep 90%", cta: "Host a session", href: "/sessions/new" },
  { id: "licensing", Icon: Stamp, title: "License your tracks", sub: "Sell creator, commercial and sync licences", cta: "License a track", href: "/licensing?tab=sell" },
  { id: "backstage", Icon: Crown, title: "Start Backstage", sub: "Monthly fan memberships for exclusive posts", cta: "Set up Backstage", href: "/backstage" },
  { id: "marketplace", Icon: ShoppingBag, title: "Sell beats & sample packs", sub: "Instant downloads, paid straight to your balance", cta: "Start selling", href: "/marketplace" },
  { id: "remix", Icon: Disc3, title: "Sell stems for remixes", sub: "Open a track for remixes and earn on every official remix", cta: "Remix my tracks", href: "/remix" },
  { id: "compose", Icon: Layers, title: "Sell your parts", sub: "Offer melodies, chords and bass lines in the Compose Room library", cta: "Offer my parts", href: "/compose/library" },
  { id: "tips", Icon: HandCoins, title: "Get tips on your posts", sub: "Fans can tip you on every track you post", cta: "Post a track", href: "/home" },
];
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

export default function PaymentsHub() {
  const router = useRouter();
  const [e, setE] = useState<Earnings | null>(null);
  const [held, setHeld] = useState<HeldItem[] | null>(null);
  const [savings, setSavings] = useState<FeeSavings>(null);
  const [filter, setFilter] = useState<"all" | "paying" | "earning">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      fetch("/api/earnings", { cache: "no-store" }).catch(() => null),
      fetch("/api/payments/overview", { cache: "no-store" }).catch(() => null),
    ]);
    if (a?.status === 401) return router.replace("/login?redirect=/payments");
    if (a?.ok) setE(await a.json());
    if (b?.ok) { const d = await b.json(); setHeld(d.held ?? []); setSavings(d.savings ?? null); } else setHeld([]);
  }, [router]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  async function connect() {
    setBusy("connect"); setNote(null);
    const r = await fetch("/api/earnings/connect", { method: "POST" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && d.url) return void (window.location.href = d.url);
    setBusy(""); setNote({ ok: false, text: d.error || "Couldn't open the bank set-up." });
  }
  async function withdraw() {
    setBusy("withdraw"); setNote(null);
    const r = await fetch("/api/marketplace/payouts", { method: "POST", credentials: "include" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) return setNote({ ok: false, text: d.error || "Couldn't request the withdrawal." });
    setNote({ ok: true, text: d.instant ? `${gbp(d.payout.amount_pence)} is on its way to your bank.` : `Withdrawal of ${gbp(d.payout.amount_pence)} requested. We'll pay it within 3 working days.` });
    void load();
  }

  const b = e?.balance;
  const inProgress = !!e?.payouts.some((p) => p.status === "requested");
  const canWithdraw = !!e && !!b && b.availablePence >= e.minPayoutPence && !inProgress;
  const change = b && b.lastMonthPence > 0 ? Math.round(((b.thisMonthPence - b.lastMonthPence) / b.lastMonthPence) * 100) : null;
  const shown = (held ?? []).filter((h) => filter === "all" || h.side === filter);
  const ways = e ? WAYS.filter((w) => !(e.balance.bySource?.[w.id] > 0)).slice(0, 4) : [];
  const activity = e ? [
    ...e.recent.map((r) => ({ id: `o${r.id}`, title: SOURCE_LABEL[r.source ?? "marketplace"] ?? "Sale", at: r.paid_at, pence: r.amount_pence, plus: true })),
    ...e.payouts.map((p) => ({ id: `p${p.id}`, title: p.status === "paid" ? "Withdrawal to bank" : "Withdrawal requested", at: p.paid_at ?? p.created_at, pence: p.amount_pence, plus: false })),
  ].sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 6) : [];

  return (
    <div className="space-y-4">
      {e && !e.account.payoutsEnabled && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-4 flex flex-wrap items-center gap-3" data-testid="bank-banner">
          <span className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/40 grid place-items-center shrink-0"><Landmark className="w-5 h-5 text-amber-700" aria-hidden="true" /></span>
          <span className="flex-1 min-w-[12rem] text-sm"><b className="block text-amber-900 dark:text-amber-200">{e.account.connected ? "Finish connecting your bank" : "Connect your bank to withdraw"}</b><span className="text-amber-800 dark:text-amber-300">One-time set-up with Stripe, about 3 minutes. Then payouts go straight to your bank.</span></span>
          <button type="button" onClick={connect} disabled={!!busy} className="rounded-full bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold px-4 py-2 disabled:opacity-60">{busy === "connect" ? "Opening Stripe…" : e.account.connected ? "Finish set-up" : "Connect bank"}</button>
        </div>
      )}

      <section className={`${card} p-5`} data-testid="balance">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2"><ShieldCheck className="w-6 h-6 text-emerald-600" aria-hidden="true" />Payments</h1>
          <Link href="/earnings" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Full earnings report →</Link>
        </div>
        <p className="text-sm text-gray-500">Everything you pay and earn on GRID. Money is held safely until the work is done.</p>
        {!b ? <div className="mt-4 h-28 rounded-xl bg-gray-50 dark:bg-zinc-800 animate-pulse" /> : (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900 p-3">
              <p className="text-[11px] font-bold uppercase text-emerald-800 dark:text-emerald-300 flex items-center gap-1"><Wallet className="w-3.5 h-3.5" aria-hidden="true" />Available</p>
              <b className="block text-2xl text-gray-900 dark:text-white" data-testid="available">{gbp(b.availablePence)}</b>
              <button type="button" onClick={withdraw} disabled={!canWithdraw || !!busy} className="mt-2 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-1.5 disabled:opacity-50">{busy === "withdraw" ? "Requesting…" : inProgress ? "Withdrawal in progress" : "Withdraw"}</button>
              {!canWithdraw && !inProgress && <p className="mt-1 text-[11px] text-gray-500">Minimum withdrawal {gbp(e!.minPayoutPence)}</p>}
            </div>
            <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-100 dark:border-zinc-700 p-3">
              <p className="text-[11px] font-bold uppercase text-gray-600 dark:text-gray-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5" aria-hidden="true" />Clearing</p>
              <b className="block text-2xl text-gray-900 dark:text-white">{gbp(b.pendingPence)}</b>
              <span className="text-xs text-gray-500">{b.pendingPence > 0 ? `Next clears ${b.nextClearAt ? day(b.nextClearAt) : "soon"}` : "Nothing waiting to clear"}</span>
            </div>
            <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-100 dark:border-zinc-700 p-3">
              <p className="text-[11px] font-bold uppercase text-gray-600 dark:text-gray-400 flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />This month</p>
              <b className="block text-2xl text-gray-900 dark:text-white">{gbp(b.thisMonthPence)}</b>
              {change !== null && <span className={`text-xs font-bold ${change >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-gray-500"}`}>{change >= 0 ? "▲" : "▼"} {Math.abs(change)}% vs last month</span>}
            </div>
          </div>
        )}
        {note && <p role="status" className={`mt-3 text-sm ${note.ok ? "text-emerald-700" : "text-red-600"}`}>{note.text}</p>}
      </section>

      <section className={`${card} overflow-hidden`} data-testid="held">
        <div className="p-4 border-b border-gray-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-gray-900 dark:text-white">Money held safely {held && held.length > 0 && <span className="ml-1 text-xs font-bold bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">{held.length} open</span>}</h2>
          <div className="flex gap-1 text-xs font-bold" role="tablist">
            {([["all", "All"], ["paying", "You're paying"], ["earning", "You're getting paid"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={`rounded-full px-3 py-1 ${filter === id ? "bg-emerald-700 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{label}</button>
            ))}
          </div>
        </div>
        {held === null ? <div className="h-24 animate-pulse" /> : shown.length === 0 ? (
          <div className="p-6 text-center text-sm text-gray-500">
            <p className="font-semibold text-gray-900 dark:text-white">Nothing held right now</p>
            <p className="mt-1">When you buy or sell gear, or book a service, GRID holds the money here until the work is done.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2"><Link href="/services" className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5">Book a service</Link><Link href="/marketplace" className="rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-3 py-1.5">Browse the Marketplace</Link></div>
          </div>
        ) : (
          <ul>
            {shown.map((h) => (
              <li key={h.id} className="p-4 border-b last:border-b-0 border-gray-100 dark:border-zinc-800 flex gap-3" data-testid="held-item">
                <span className={`w-11 h-11 shrink-0 rounded-lg grid place-items-center ${h.kind === "service" ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-700"} dark:bg-zinc-800`}>{h.kind === "service" ? <Headphones className="w-5 h-5" aria-hidden="true" /> : <ShoppingBag className="w-5 h-5" aria-hidden="true" />}</span>
                <span className="flex-1 min-w-0 text-sm">
                  <span className={`text-[10px] font-bold uppercase rounded px-1.5 py-0.5 ${h.side === "paying" ? "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"}`}>{h.side === "paying" ? <><ArrowUpRight className="inline w-3 h-3" aria-hidden="true" /> You&apos;re paying</> : <><ArrowDownLeft className="inline w-3 h-3" aria-hidden="true" /> You&apos;re getting paid</>}</span>
                  <b className="block mt-1 text-gray-900 dark:text-white truncate">{h.title}</b>
                  {h.other && <span className="block text-xs text-gray-500">{h.side === "paying" ? `from ${h.other}` : `for ${h.other}`}</span>}
                  <span className="block text-xs mt-1 text-gray-700 dark:text-gray-300">{h.status}{h.when && <span className="text-gray-500"> · {h.when}</span>}</span>
                  {open === h.id && (
                    <span className="mt-2 block rounded-lg bg-gray-50 dark:bg-zinc-800 border border-gray-100 dark:border-zinc-700 p-2 text-xs max-w-xs" data-testid="breakdown">
                      {h.breakdown.map((r) => <span key={r.label} className={`flex justify-between ${r.strong ? "border-t border-gray-200 dark:border-zinc-700 mt-1 pt-1 font-bold" : "text-gray-600 dark:text-gray-400"}`}><span>{r.label}</span><span>{r.pence < 0 ? `−${gbp(-r.pence)}` : gbp(r.pence)}</span></span>)}
                    </span>
                  )}
                  <span className="mt-2 flex flex-wrap gap-3 text-xs">
                    <button type="button" onClick={() => setOpen(open === h.id ? null : h.id)} aria-expanded={open === h.id} className="font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-0.5">Payment breakdown <ChevronDown className={`w-3 h-3 transition-transform ${open === h.id ? "rotate-180" : ""}`} aria-hidden="true" /></button>
                    <Link href={h.problemHref} className="font-bold text-red-600 hover:underline">Report a problem</Link>
                  </span>
                </span>
                <span className="text-right shrink-0">
                  <b className="block text-gray-900 dark:text-white">{gbp(h.amountPence)}</b>
                  <Link href={h.action.href} className={`mt-2 inline-block rounded-full text-xs font-bold px-3 py-1.5 ${h.action.main ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "border border-emerald-600 text-emerald-700 dark:text-emerald-400"}`}>{h.action.label}</Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {savings && savings.savePence >= 100 && (
        <section className="rounded-xl p-4 bg-gradient-to-r from-amber-50 to-white dark:from-amber-900/20 dark:to-zinc-900 border border-amber-200 dark:border-amber-900 flex flex-wrap items-center gap-4" data-testid="fee-savings">
          <span className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/40 grid place-items-center shrink-0"><Crown className="w-6 h-6 text-amber-600" aria-hidden="true" /></span>
          <span className="flex-1 min-w-[14rem] text-sm">
            <span className="text-[10px] font-bold uppercase bg-amber-100 text-amber-800 rounded px-1.5 py-0.5">Save on fees</span>
            <b className="block mt-1 text-gray-900 dark:text-white">You&apos;ve sold {gbp(savings.salesPence)} on GRID this year.</b>
            <span className="text-gray-600 dark:text-gray-400">Premium halves the selling fee. You&apos;d have kept <b className="text-emerald-700 dark:text-emerald-400">{gbp(savings.savePence)} more</b>.</span>
          </span>
          <Link href="/pro" data-cta="payments-fee-savings" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 whitespace-nowrap">Upgrade to Premium</Link>
        </section>
      )}

      {ways.length > 0 && (
        <section className={`${card} p-4`} data-testid="ways-to-earn">
          <h2 className="font-bold text-gray-900 dark:text-white">Ways to earn more on GRID</h2>
          <p className="text-xs text-gray-500">You haven&apos;t earned from these yet. Each takes a few minutes to set up.</p>
          <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ways.map(({ id, Icon, title, sub, cta, href }) => (
              <li key={id} className="rounded-xl border border-gray-200 dark:border-zinc-800 p-3">
                <Icon className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                <b className="block mt-1 text-sm text-gray-900 dark:text-white">{title}</b>
                <span className="block text-xs text-gray-500">{sub}</span>
                <Link href={href} className="mt-2 inline-block rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-3 py-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">{cta}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {activity.length > 0 && (
        <section className={`${card} p-4`} data-testid="activity">
          <div className="flex items-center justify-between"><h2 className="font-bold text-gray-900 dark:text-white">Recent activity</h2><Link href="/earnings" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See all</Link></div>
          {activity.map((a) => (
            <div key={a.id} className="mt-2 flex items-center gap-3 text-sm">
              <span className={`w-8 h-8 shrink-0 rounded-full grid place-items-center ${a.plus ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30" : "bg-gray-100 text-gray-600 dark:bg-zinc-800"}`}>{a.plus ? <ArrowDownLeft className="w-4 h-4" aria-hidden="true" /> : <ArrowUpRight className="w-4 h-4" aria-hidden="true" />}</span>
              <span className="flex-1 min-w-0"><b className="block truncate text-gray-900 dark:text-white">{a.title}</b><span className="text-xs text-gray-500">{day(a.at)}</span></span>
              <b className={a.plus ? "text-emerald-700 dark:text-emerald-400" : "text-gray-700 dark:text-gray-300"}>{a.plus ? "+" : "−"}{gbp(a.pence)}</b>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

/** Right column: how GRID's held payments protect both sides. */
export function ProtectionCard() {
  return (
    <section className={`${card} p-4`} data-testid="protection">
      <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500">How GRID protects you</h2>
      {["Buyers pay up front and GRID holds the money", "Sellers are paid when the work is delivered", "Problem? GRID steps in and refunds if needed"].map((x) => (
        <p key={x} className="mt-2 text-sm text-gray-800 dark:text-gray-200 flex gap-2"><Check className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" aria-hidden="true" />{x}</p>
      ))}
      <p className="mt-3 text-xs text-gray-500 flex items-start gap-1"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />Never pay outside GRID: you lose this protection.</p>
      <Link href="/orders" className="mt-3 inline-block text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">All my orders →</Link>
    </section>
  );
}

