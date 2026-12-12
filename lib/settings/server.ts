// Server-only: data for Settings → Account and Settings → Payments.
import { createAdminClient } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { getPayoutAccount } from "@/lib/payouts";
import { sellerBalance } from "@/lib/marketplace-seller";
import { feeSavings } from "@/lib/payments/hub";
import { loadOrders } from "@/lib/orders/hub";
import { byNewest, musicLinks, profileStrength, spentThisMonth, type Purchase } from "./core";

type User = { id: string; email?: string | null; email_confirmed_at?: string | null; created_at?: string; last_sign_in_at?: string | null; new_email?: string | null };
const quiet = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

export async function accountData(user: User) {
  const admin = createAdminClient();
  const [{ data: p }, payout] = await Promise.all([
    admin.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    getPayoutAccount(user.id).catch(() => null),
  ]);
  const prof = (p ?? {}) as Record<string, unknown>;
  const realName = prof.full_name && !String(prof.full_name).includes("@") ? String(prof.full_name) : null;
  return {
    email: user.email ?? null,
    emailVerified: !!user.email_confirmed_at,
    pendingEmail: user.new_email ?? null,
    memberSince: user.created_at ?? null,
    lastSignIn: user.last_sign_in_at ?? null,
    profile: {
      name: realName ?? (prof.username as string) ?? "Your profile",
      username: (prof.username as string) ?? null,
      avatar: (prof.avatar_url as string) ?? null,
      line: [prof.role, prof.genre, prof.city].filter(Boolean).join(" · "),
    },
    strength: profileStrength(prof),
    links: musicLinks(prof),
    payouts: payout ? (payout.payouts_enabled ? "ready" : "started") : "none",
    shopify: (prof.shopify_domain as string) ?? null,
  };
}

/** The saved card on the member's Stripe customer (brand, last 4, expiry), if any. Never the full number. */
async function savedCard(customerId: string | null) {
  if (!customerId) return null;
  try {
    const c = await stripe.customers.retrieve(customerId, { expand: ["invoice_settings.default_payment_method"] });
    if ("deleted" in c && c.deleted) return null;
    let pm = (c as { invoice_settings?: { default_payment_method?: unknown } }).invoice_settings?.default_payment_method as { card?: { brand: string; last4: string; exp_month: number; exp_year: number } } | null | undefined;
    if (!pm?.card) {
      const list = await stripe.paymentMethods.list({ customer: customerId, type: "card", limit: 1 });
      pm = list.data[0] as typeof pm;
    }
    return pm?.card ? { brand: pm.card.brand, last4: pm.card.last4, exp: `${String(pm.card.exp_month).padStart(2, "0")}/${String(pm.card.exp_year).slice(-2)}` } : null;
  } catch {
    return null;
  }
}

async function planInvoices(customerId: string | null): Promise<Purchase[]> {
  if (!customerId) return [];
  try {
    const inv = await stripe.invoices.list({ customer: customerId, limit: 6 });
    return inv.data.map((i) => ({
      id: `inv:${i.id}`, kind: "plan" as const, title: (i.lines?.data?.[0]?.description as string | undefined)?.replace(/^\d+\s*×\s*/, "").replace(/\s*\(at [^)]*\)\s*$/, "") || "GRID plan",
      date: new Date((i.created ?? 0) * 1000).toISOString(), amountPence: i.amount_paid ?? i.total ?? 0, status: i.status ?? "open", href: null, receiptUrl: i.hosted_invoice_url ?? null,
    }));
  } catch {
    return [];
  }
}

export async function paymentsData(userId: string) {
  const admin = createAdminClient();
  const [{ data: prof }, wallet, orders, coins, deals, balance, payout, savings] = await Promise.all([
    admin.from("profiles").select("stripe_customer_id").eq("id", userId).maybeSingle(),
    admin.from("coin_wallets").select("balance_coins").eq("user_id", userId).maybeSingle(),
    loadOrders(userId, "buying").catch(() => []),
    quiet<Record<string, unknown>>(admin.from("coin_purchases").select("id, coins, amount_pence, status, created_at, paid_at").eq("user_id", userId).in("status", ["paid", "refunded"]).order("created_at", { ascending: false }).limit(20)),
    quiet<Record<string, unknown>>(admin.from("licence_deals").select("id, listing_id, licence_type, amount_pence, fee_pence, status, created_at, paid_at").eq("buyer_id", userId).in("status", ["active", "refunded", "revoked"]).order("created_at", { ascending: false }).limit(20)),
    sellerBalance(admin, userId).catch(() => null),
    getPayoutAccount(userId).catch(() => null),
    feeSavings(userId).catch(() => null),
  ]);
  const customerId = (prof?.stripe_customer_id as string) ?? null;
  const [card, invoices] = await Promise.all([savedCard(customerId), planInvoices(customerId)]);
  const listingIds = [...new Set(deals.map((d) => d.listing_id as string))];
  const titles = listingIds.length ? new Map((await quiet<Record<string, unknown>>(admin.from("licence_listings").select("id, track_title").in("id", listingIds))).map((l) => [l.id as string, l.track_title as string])) : new Map<string, string>();

  const purchases: Purchase[] = byNewest([
    ...orders.map((o) => ({ id: `o:${o.kind}:${o.id}`, kind: o.kind, title: o.title, date: o.date, amountPence: o.amountPence, status: o.status, href: o.href, receiptUrl: null })),
    ...coins.map((c) => ({ id: `c:${c.id}`, kind: "coins" as const, title: `${Number(c.coins).toLocaleString("en-GB")} GRID coins`, date: String(c.paid_at ?? c.created_at), amountPence: Number(c.amount_pence), status: String(c.status), href: null, receiptUrl: null })),
    ...deals.map((d) => ({ id: `l:${d.id}`, kind: "licence" as const, title: `${titles.get(d.listing_id as string) ?? "Track"} (licence)`, date: String(d.paid_at ?? d.created_at), amountPence: Number(d.amount_pence) + Number(d.fee_pence), status: String(d.status), href: "/licensing?tab=mine", receiptUrl: null })),
    ...invoices,
  ]).slice(0, 12);

  return {
    coins: Number(wallet.data?.balance_coins ?? 0),
    spentThisMonthPence: spentThisMonth(purchases),
    // Earned and not yet withdrawn: still clearing plus ready to withdraw.
    waitingPence: balance ? balance.pendingPence + balance.availablePence : 0,
    card,
    hasCustomer: !!customerId,
    purchases,
    payouts: payout ? (payout.payouts_enabled ? "ready" : "started") : "none",
    savings,
  };
}
