// Server-only: what the Payments page needs beyond /api/earnings: payments GRID is
// holding right now (as buyer and as seller) and what Premium would have saved on fees.
// Read-only: releasing, confirming and reporting problems stay on each order's own page.
import { createAdminClient } from "@/lib/supabase/admin";
import { getEntitlements } from "@/lib/entitlements/server";
import { FEATURES } from "@/lib/entitlements/catalog";

export type HeldItem = {
  id: string; kind: "gear" | "service"; side: "paying" | "earning";
  title: string; other: string | null; amountPence: number; status: string; when: string | null;
  action: { label: string; href: string; main: boolean };
  problemHref: string;
  breakdown: { label: string; pence: number; strong?: boolean }[];
};
export type FeeSavings = { salesPence: number; savePence: number } | null;

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
const n = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;
const nameOf = (p?: Row) => (p ? ((p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) as string) ?? null : null);
const day = (iso: unknown) => (iso ? new Date(String(iso)).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null);

const SERVICE_HELD = ["in_progress", "delivered", "revision", "booked", "awaiting_balance", "performed", "disputed"];

export async function heldPayments(userId: string): Promise<HeldItem[]> {
  const admin = createAdminClient();
  const [gearBuy, gearSell, svcBuy, svcSell] = await Promise.all([
    quiet(admin.from("marketplace_orders").select("id, listing_id, buyer_id, seller_id, held, shipped_at, received_at, release_at, released_at, refunded_at, problem_at, amount_pence, shipping_pence, fee_pence, total_pence, paid_at").eq("buyer_id", userId).eq("status", "paid").eq("held", true).is("released_at", null).is("refunded_at", null).limit(50)),
    quiet(admin.from("marketplace_orders").select("id, listing_id, buyer_id, seller_id, held, shipped_at, received_at, release_at, released_at, refunded_at, problem_at, amount_pence, shipping_pence, fee_pence, total_pence, paid_at").eq("seller_id", userId).eq("status", "paid").eq("held", true).is("released_at", null).is("refunded_at", null).limit(50)),
    quiet(admin.from("service_orders").select("id, title, buyer_id, seller_id, status, price_pence, buyer_fee_pence, seller_fee_pence, total_pence, seller_earn_pence, auto_release_at, event_date, created_at").eq("buyer_id", userId).in("status", SERVICE_HELD).limit(50)),
    quiet(admin.from("service_orders").select("id, title, buyer_id, seller_id, status, price_pence, buyer_fee_pence, seller_fee_pence, total_pence, seller_earn_pence, auto_release_at, event_date, created_at").eq("seller_id", userId).in("status", SERVICE_HELD).limit(50)),
  ]);
  const listingIds = [...new Set([...gearBuy, ...gearSell].map((o) => o.listing_id as string))];
  const people = [...new Set([...gearBuy.map((o) => o.seller_id), ...gearSell.map((o) => o.buyer_id), ...svcBuy.map((o) => o.seller_id), ...svcSell.map((o) => o.buyer_id)] as string[])];
  const [listings, profiles] = await Promise.all([
    listingIds.length ? quiet(admin.from("marketplace_listings").select("id, title").in("id", listingIds)) : Promise.resolve([]),
    people.length ? quiet(admin.from("profiles").select("id, full_name, username").in("id", people)) : Promise.resolve([]),
  ]);
  const title = new Map(listings.map((l) => [l.id as string, l.title as string]));
  const who = new Map(profiles.map((p) => [p.id as string, nameOf(p)]));
  const out: HeldItem[] = [];

  for (const [rows, side] of [[gearBuy, "paying"], [gearSell, "earning"]] as const) {
    for (const o of rows) {
      const shipped = !!o.shipped_at, problem = !!o.problem_at;
      const status = problem ? "Problem reported. GRID is looking into it"
        : side === "paying" ? (shipped ? "On its way. Confirm when it arrives to release the money" : "Paid and held. Waiting for the seller to send it")
        : (shipped ? "Sent. Waiting for the buyer to confirm" : "Paid and held. Send it to get paid");
      const href = side === "paying" ? "/marketplace/orders" : "/marketplace/orders?tab=selling";
      const item = n(o.amount_pence), ship = n(o.shipping_pence), fee = n(o.fee_pence), total = n(o.total_pence) || item + ship + fee;
      out.push({
        id: `gear:${o.id}`, kind: "gear", side, title: title.get(o.listing_id as string) ?? "Gear",
        other: who.get((side === "paying" ? o.seller_id : o.buyer_id) as string) ?? null,
        amountPence: side === "paying" ? total : item + ship, status,
        when: o.release_at ? `Released by ${day(o.release_at)}` : null,
        action: side === "paying" ? { label: shipped ? "Confirm received" : "View order", href, main: shipped } : { label: shipped ? "Track order" : "Mark as sent", href, main: !shipped },
        problemHref: "/orders/problems",
        breakdown: side === "paying"
          ? [{ label: "Item", pence: item }, ...(ship ? [{ label: "Delivery", pence: ship }] : []), ...(fee ? [{ label: "Buyer protection", pence: fee }] : []), { label: "You paid", pence: total, strong: true }]
          : [{ label: "Item", pence: item }, ...(ship ? [{ label: "Delivery", pence: ship }] : []), { label: "Held for you", pence: item + ship, strong: true }],
      });
    }
  }
  for (const [rows, side] of [[svcBuy, "paying"], [svcSell, "earning"]] as const) {
    for (const o of rows) {
      const st = String(o.status);
      const delivered = st === "delivered" || st === "performed";
      const booking = st === "booked" || st === "awaiting_balance";
      const status = st === "disputed" ? "Problem reported. GRID is looking into it"
        : side === "paying" ? (delivered ? "Delivered. Check it and release the money" : st === "booked" || st === "awaiting_balance" ? "Booked and held until the date" : "Paid and held while the work is done")
        : (delivered ? "Delivered. Waiting for the buyer to approve" : st === "booked" || st === "awaiting_balance" ? "Booked. You're paid after the date" : "Paid and held. Deliver the work to get paid");
      const href = `/services/orders/${o.id}`;
      const price = n(o.price_pence), bfee = n(o.buyer_fee_pence), sfee = n(o.seller_fee_pence), total = n(o.total_pence) || price + bfee, earn = n(o.seller_earn_pence) || price - sfee;
      out.push({
        id: `service:${o.id}`, kind: "service", side, title: String(o.title ?? "Service"),
        other: who.get((side === "paying" ? o.seller_id : o.buyer_id) as string) ?? null,
        amountPence: side === "paying" ? total : earn, status,
        when: o.auto_release_at ? `Auto-releases ${day(o.auto_release_at)}` : o.event_date ? `Date: ${day(o.event_date)}` : null,
        action: side === "paying" ? { label: delivered ? "Approve & release" : "View order", href, main: delivered }
          : { label: booking ? "View booking" : delivered ? "View order" : "Deliver work", href, main: !delivered && !booking },
        problemHref: href,
        breakdown: side === "paying"
          ? [{ label: "Service price", pence: price }, ...(bfee ? [{ label: "Buyer protection", pence: bfee }] : []), { label: "You paid", pence: total, strong: true }]
          : [{ label: "Service price", pence: price }, ...(sfee ? [{ label: "GRID fee", pence: -sfee }] : []), { label: "You'll get", pence: earn, strong: true }],
      });
    }
  }
  return out;
}

/** What this year's Marketplace, gear and Licensing sales would have kept on Premium's lower fees. */
export async function feeSavings(userId: string): Promise<FeeSavings> {
  const { tier, features } = await getEntitlements(userId);
  if (tier === "premium") return null;
  const admin = createAdminClient();
  const since = new Date(new Date().getFullYear(), 0, 1).toISOString();
  const [orders, deals] = await Promise.all([
    quiet(admin.from("marketplace_orders").select("amount_pence, held, paid_at, refunded_at").eq("seller_id", userId).eq("status", "paid").gte("paid_at", since).limit(5000)),
    quiet(admin.from("licence_deals").select("amount_pence, paid_at").eq("seller_id", userId).gte("paid_at", since).limit(5000)),
  ]);
  let sales = 0, save = 0;
  const premium = FEATURES;
  for (const o of orders) {
    if (o.refunded_at) continue;
    const amt = n(o.amount_pence);
    sales += amt;
    save += amt * (o.held ? Math.max(0, n(features.gear_fee_rate) - premium.gear_fee_rate.values.premium) : Math.max(0, n(features.seller_fee_rate) - premium.seller_fee_rate.values.premium));
  }
  for (const d of deals) {
    const amt = n(d.amount_pence);
    sales += amt;
    save += amt * Math.max(0, n(features.seller_fee_rate) - premium.seller_fee_rate.values.premium);
  }
  return { salesPence: sales, savePence: Math.round(save) };
}
