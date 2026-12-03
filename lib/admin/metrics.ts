// Server-only: the numbers on the Admin executive dashboard. Every figure
// comes from GRID's own database; a table that isn't there yet shows as 0
// instead of breaking the page.
import { createAdminClient } from "@/lib/supabase/admin";
import { PLANS } from "@/lib/pro";

const DAY = 86400000;
const iso = (ms: number) => new Date(ms).toISOString();

export type ExecMetrics = {
  members: { total: number; new7: number; new30: number; prev30: number; daily: { day: string; n: number }[] };
  plans: { pro: number; premium: number; trialing: number; pastDue: number; mrrPence: number };
  money30: { ticketsPence: number; ticketFeesPence: number; marketplacePence: number; marketplaceFeesPence: number; servicesPence: number; orders: number };
  todo: { key: string; label: string; href: string; n: number }[];
  generatedAt: string;
};

/** Daily sign-ups for the chart: oldest → newest, missing days as 0. */
export function dailyCounts(dates: string[], days: number, now = Date.now()) {
  const out: { day: string; n: number }[] = [];
  const idx = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const day = iso(now - i * DAY).slice(0, 10);
    idx.set(day, out.length);
    out.push({ day, n: 0 });
  }
  for (const d of dates) {
    const i = idx.get(String(d).slice(0, 10));
    if (i !== undefined) out[i].n++;
  }
  return out;
}

/** Monthly plan income estimate: every paying member at the monthly price. */
export const mrrEstimate = (pro: number, premium: number) => pro * PLANS.pro.pence + premium * PLANS.premium.pence;

export async function execMetrics(now = Date.now()): Promise<ExecMetrics> {
  const admin = createAdminClient();
  const since30 = iso(now - 30 * DAY), since7 = iso(now - 7 * DAY), since60 = iso(now - 60 * DAY);
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => { const r = await q; return r.error ? 0 : r.count ?? 0; };
  const rows = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
  const head = { count: "exact" as const, head: true };

  const [total, new7, new30, prev30, signups, subs, ticketOrders, mOrders, sOrders, ...todoCounts] = await Promise.all([
    count(admin.from("profiles").select("id", head)),
    count(admin.from("profiles").select("id", head).gte("created_at", since7)),
    count(admin.from("profiles").select("id", head).gte("created_at", since30)),
    count(admin.from("profiles").select("id", head).gte("created_at", since60).lt("created_at", since30)),
    rows<{ created_at: string }>(admin.from("profiles").select("created_at").gte("created_at", since30).limit(50000)),
    rows<{ plan: string; status: string }>(admin.from("subscriptions").select("plan, status").in("status", ["active", "trialing", "past_due"]).limit(50000)),
    rows<{ total_amount: number | string | null; platform_fee: number | string | null }>(admin.from("orders").select("total_amount, platform_fee").eq("status", "paid").gte("created_at", since30).limit(50000)),
    rows<{ amount_pence: number | null; fee_pence: number | null }>(admin.from("marketplace_orders").select("amount_pence, fee_pence").eq("status", "paid").gte("paid_at", since30).limit(50000)),
    rows<{ paid_pence: number | null; refunded_pence: number | null }>(admin.from("service_orders").select("paid_pence, refunded_pence").gte("created_at", since30).limit(50000)),
    count(admin.from("content_reports").select("id", head).eq("status", "open")),
    count(admin.from("service_orders").select("id", head).eq("status", "disputed")),
    count(admin.from("marketplace_orders").select("id", head).not("problem_at", "is", null).is("released_at", null).is("refunded_at", null)),
    count(admin.from("ad_campaigns").select("id", head).eq("status", "in_review")),
    count(admin.from("marketplace_payouts").select("id", head).eq("status", "requested")),
    count(admin.from("support_requests").select("id", head).eq("status", "open")),
    count(admin.from("contact_messages").select("id", head).eq("status", "new")),
  ]);

  const paying = subs.filter((s) => s.status === "active" || s.status === "past_due");
  const pro = paying.filter((s) => s.plan === "pro").length;
  const premium = paying.filter((s) => s.plan === "premium").length;
  const pounds = (v: unknown) => Math.round((Number(v) || 0) * 100);
  const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
  const TODO: [string, string, string][] = [
    ["reports", "Reports to review", "/admin/reports"],
    ["disputes", "Service disputes", "/admin/disputes"],
    ["gear", "Gear problems on hold", "/admin/gear"],
    ["ads", "Ads waiting for review", "/admin/ads"],
    ["withdrawals", "Withdrawals to pay", "/admin/withdrawals"],
    ["support", "Open support questions", "/admin/support"],
    ["contact", "New contact messages", "/admin/messages"],
  ];

  return {
    members: { total, new7, new30, prev30, daily: dailyCounts(signups.map((r) => r.created_at), 30, now) },
    plans: { pro, premium, trialing: subs.filter((s) => s.status === "trialing").length, pastDue: subs.filter((s) => s.status === "past_due").length, mrrPence: mrrEstimate(pro, premium) },
    money30: {
      ticketsPence: sum(ticketOrders, (o) => pounds(o.total_amount)),
      ticketFeesPence: sum(ticketOrders, (o) => pounds(o.platform_fee)),
      marketplacePence: sum(mOrders, (o) => o.amount_pence ?? 0),
      marketplaceFeesPence: sum(mOrders, (o) => o.fee_pence ?? 0),
      servicesPence: sum(sOrders, (o) => Math.max(0, (o.paid_pence ?? 0) - (o.refunded_pence ?? 0))),
      orders: ticketOrders.length + mOrders.length + sOrders.filter((o) => (o.paid_pence ?? 0) > 0).length,
    },
    todo: TODO.map(([key, label, href], i) => ({ key, label, href, n: todoCounts[i] as number })),
    generatedAt: iso(now),
  };
}
