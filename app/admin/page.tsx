import Link from "next/link";
import { BadgePoundSterling, CreditCard, ShoppingBag, Ticket, Users } from "lucide-react";
import { execMetrics } from "@/lib/admin/metrics";

export const dynamic = "force-dynamic";
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

// Admin index: each page below checks that the visitor is an admin.
const LINKS = [
  { href: "/admin/reports", title: "Reports", text: "Posts, profiles and listings members reported. Review, act or dismiss." },
  { href: "/admin/reviewers", title: "Reviewers", text: "Curators, A&Rs and radio taking pitches. Verify their playlists and stations." },
  { href: "/admin/audit", title: "Audit log", text: "Every admin action: who did what, and when. Permanent." },
  { href: "/admin/security", title: "Security events", text: "Blocked cross-site requests, rate-limit hits, refused admin access and account deletions." },
  { href: "/admin/ledger", title: "Money ledger", text: "Every payment, fee, refund and payout, month by month, with CSV for your accountant." },
  { href: "/admin/problems", title: "Problem centre", text: "Every buyer problem case, with 24-hour deadlines, AI suggestions and decisions (refund, partial refund or release)." },
  { href: "/admin/terms", title: "Price and fee changes", text: "Schedule a price or fee change with 30 days' notice; existing members keep old terms for 12 months." },
  { href: "/admin/disputes", title: "Service disputes", text: "Settle reported GRID Services orders (refund, release or split)." },
  { href: "/admin/messages", title: "Contact messages", text: "Messages sent from the Contact page." },
  { href: "/admin/surveys", title: "Surveys", text: "Answers from the GRID Surveys card, with CSV download." },
  { href: "/admin/gear", title: "Gear orders", text: "Gear payments on hold; settle reported problems (release or refund)." },
  { href: "/admin/support", title: "Support", text: "Questions passed on by Remi, booked calls, and the hours people can book." },
  { href: "/admin/ads", title: "Ad review", text: "Approve or reject paid ads (rejecting refunds them)." },
  { href: "/admin/withdrawals", title: "Withdrawals", text: "Pay members who asked to withdraw their earnings." },
  { href: "/admin/payouts", title: "Promoter payouts", text: "Promoter commission payouts." },
  { href: "/admin/featured", title: "Featured", text: "Featured content." },
  { href: "/admin/curators", title: "Curators", text: "Playlist curators." },
  { href: "/admin/claims", title: "Claims", text: "Profile claims." },
  { href: "/admin/waitlist", title: "Waitlist", text: "Waitlist sign-ups." },
  { href: "/admin/rights", title: "Rights", text: "Check evidence and verify songs and recordings; settle disputed claims." },
];

export default async function Page() {
  // /admin is admins-only (checked in proxy.ts).
  const m = await execMetrics();
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5";
  const trend = m.members.prev30 ? Math.round(((m.members.new30 - m.members.prev30) / m.members.prev30) * 100) : null;
  const peak = Math.max(1, ...m.members.daily.map((d) => d.n));
  const gmv = m.money30.ticketsPence + m.money30.marketplacePence + m.money30.servicesPence;
  const todo = m.todo.filter((t) => t.n > 0);
  const kpis = [
    { icon: Users, label: "Members", value: m.members.total.toLocaleString("en-GB"), note: `+${m.members.new7} this week · +${m.members.new30} in 30 days${trend === null ? "" : ` (${trend >= 0 ? "+" : ""}${trend}% vs previous 30)`}` },
    { icon: CreditCard, label: "Monthly plan income (est.)", value: gbp(m.plans.mrrPence), note: `${m.plans.pro} Pro · ${m.plans.premium} Premium${m.plans.trialing ? ` · ${m.plans.trialing} on trial` : ""}${m.plans.pastDue ? ` · ${m.plans.pastDue} payment failed` : ""}` },
    { icon: ShoppingBag, label: "Sales through GRID, 30 days", value: gbp(gmv), note: `${m.money30.orders} paid orders` },
    { icon: BadgePoundSterling, label: "GRID fees, 30 days", value: gbp(m.money30.ticketFeesPence + m.money30.marketplaceFeesPence), note: "Ticket + marketplace fees" },
  ];
  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Admin</h1>

      <section aria-labelledby="exec-h" className="mt-6">
        <h2 id="exec-h" className="sr-only">Executive dashboard</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className={card}>
              <p className="text-xs font-semibold text-gray-500 flex items-center gap-1.5"><k.icon className="w-4 h-4 text-emerald-600" aria-hidden="true" />{k.label}</p>
              <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">{k.value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{k.note}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-3 lg:grid-cols-3 mt-3">
          <div className={`${card} lg:col-span-2`}>
            <p className="font-bold text-gray-900 dark:text-white">New members per day</p>
            <p className="text-xs text-gray-500">Last 30 days</p>
            <div className="mt-3 flex items-end gap-[3px] h-28" role="img" aria-label={`New members per day, last 30 days: ${m.members.daily.map((d) => d.n).join(", ")}`}>
              {m.members.daily.map((d) => (
                <div key={d.day} className="flex-1 bg-emerald-600 rounded-t" style={{ height: `${Math.max(2, (d.n / peak) * 100)}%` }} title={`${d.day}: ${d.n}`} />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-gray-500"><span>{m.members.daily[0]?.day.slice(5)}</span><span>today</span></div>
          </div>
          <div className={card}>
            <p className="font-bold text-gray-900 dark:text-white">Sales by type, 30 days</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="flex items-center gap-1.5 text-gray-600 dark:text-gray-400"><Ticket className="w-4 h-4 text-emerald-600" aria-hidden="true" />Tickets</dt><dd className="font-semibold tabular-nums">{gbp(m.money30.ticketsPence)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-600 dark:text-gray-400 pl-5">Marketplace and gear</dt><dd className="font-semibold tabular-nums">{gbp(m.money30.marketplacePence)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-600 dark:text-gray-400 pl-5">Services</dt><dd className="font-semibold tabular-nums">{gbp(m.money30.servicesPence)}</dd></div>
            </dl>
            <p className="mt-3 text-[11px] text-gray-500">Plan income is an estimate: every paying member counted at the monthly price. Exact figures are in Stripe.</p>
          </div>
        </div>

        <div className={`${card} mt-3`}>
          <p className="font-bold text-gray-900 dark:text-white">Needs your attention</p>
          {todo.length === 0 ? <p className="text-sm text-gray-500 mt-1">All clear: nothing waiting.</p> : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {todo.map((t) => <li key={t.key}><Link href={t.href} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-amber-300 bg-amber-50 dark:bg-amber-900/20 text-sm font-semibold text-amber-900 dark:text-amber-200 hover:border-amber-500"><span className="tabular-nums">{t.n}</span>{t.label}</Link></li>)}
            </ul>
          )}
        </div>
      </section>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mt-6">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="block bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 hover:border-emerald-400 transition-colors">
              <p className="font-bold text-gray-900 dark:text-white">{l.title}</p>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{l.text}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
