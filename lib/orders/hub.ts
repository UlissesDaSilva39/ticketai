// Server-only: one order history for everything a member buys or sells on
// GRID (tickets, gear, downloads and merch, services), plus the problems
// (disputes) on those orders. It only reads; each order keeps its own page,
// where the actions (confirm, report a problem, download…) still live.
import { createAdminClient } from "@/lib/supabase/admin";
import { orderStage } from "@/lib/gear/catalog";
import { ORDER_STATUS } from "@/lib/services/catalog";

export type OrderKind = "ticket" | "gear" | "digital" | "service";
export type Tone = "emerald" | "amber" | "blue" | "red" | "gray";
export type HubOrder = {
  id: string; kind: OrderKind; title: string; detail: string | null; other: string | null;
  amountPence: number | null; date: string; status: string; tone: Tone; href: string;
  problem: null | { open: boolean; text: string | null; outcome: string | null; at: string | null };
};

const KIND_LABEL: Record<OrderKind, string> = { ticket: "Ticket", gear: "Gear", digital: "Download / merch", service: "Service" };
export const kindLabel = (k: OrderKind) => KIND_LABEL[k];

type Side = "buying" | "selling";
const name = (p?: { full_name?: string | null; username?: string | null } | null) => (p ? (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username) ?? null : null);
const pounds = (v: unknown) => (v === null || v === undefined || v === "" ? null : Math.round(Number(v) * 100));

export async function loadOrders(userId: string, side: Side): Promise<HubOrder[]> {
  const admin = createAdminClient();
  const quiet = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
  const now = Date.now();

  const [tickets, mOrders, sOrders] = await Promise.all([
    side === "buying"
      ? quiet<{ id: string; event_id: string; ticket_type: string | null; price: number | string | null; status: string | null; checked_in_at: string | null; created_at: string }>(
          admin.from("tickets").select("id, event_id, ticket_type, price, status, checked_in_at, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(200))
      : Promise.resolve([]),
    quiet<Record<string, unknown>>(admin.from("marketplace_orders").select("id, listing_id, buyer_id, seller_id, status, held, delivery_method, paid_at, shipped_at, received_at, release_at, released_at, problem_at, refunded_at, problem, total_pence, amount_pence, created_at")
      .eq(side === "buying" ? "buyer_id" : "seller_id", userId).in("status", ["paid", "refunded"]).order("created_at", { ascending: false }).limit(200)),
    quiet<Record<string, unknown>>(admin.from("service_orders").select("id, title, buyer_id, seller_id, status, total_pence, price_pence, seller_fee_pence, dispute_reason, resolution, created_at, updated_at")
      .eq(side === "buying" ? "buyer_id" : "seller_id", userId).neq("status", "pending_payment").order("created_at", { ascending: false }).limit(200)),
  ]);

  const eventIds = [...new Set(tickets.map((t) => t.event_id))];
  const listingIds = [...new Set(mOrders.map((o) => o.listing_id as string))];
  const peopleIds = [...new Set([...mOrders, ...sOrders].map((o) => (side === "buying" ? o.seller_id : o.buyer_id) as string).filter(Boolean))];
  const [events, listings, people] = await Promise.all([
    eventIds.length ? quiet<{ id: string; title: string; start_date: string | null; venue_name: string | null }>(admin.from("events").select("id, title, start_date, venue_name").in("id", eventIds)) : Promise.resolve([]),
    listingIds.length ? quiet<{ id: string; title: string; kind: string }>(admin.from("marketplace_listings").select("id, title, kind").in("id", listingIds)) : Promise.resolve([]),
    peopleIds.length ? quiet<{ id: string; full_name: string | null; username: string | null }>(admin.from("profiles").select("id, full_name, username").in("id", peopleIds)) : Promise.resolve([]),
  ]);
  const ev = new Map(events.map((e) => [e.id, e]));
  const li = new Map(listings.map((l) => [l.id, l]));
  const pp = new Map(people.map((p) => [p.id, p]));
  const out: HubOrder[] = [];

  for (const t of tickets) {
    const e = ev.get(t.event_id);
    const past = e?.start_date ? new Date(e.start_date).getTime() < now - 12 * 3600000 : false;
    const st = t.status === "cancelled" || t.status === "refunded" ? { s: t.status === "refunded" ? "Refunded" : "Cancelled", tone: "gray" as Tone }
      : t.checked_in_at || t.status === "used" ? { s: "Used", tone: "gray" as Tone }
      : past ? { s: "Event over", tone: "gray" as Tone } : { s: "Valid: show the QR code at the door", tone: "emerald" as Tone };
    out.push({
      id: t.id, kind: "ticket", title: e?.title ?? "Event ticket",
      detail: [t.ticket_type, e?.start_date ? new Date(e.start_date).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null, e?.venue_name].filter(Boolean).join(" · ") || null,
      other: null, amountPence: pounds(t.price), date: t.created_at, status: st.s, tone: st.tone, href: `/tickets/${t.id}`, problem: null,
    });
  }

  for (const o of mOrders) {
    const l = li.get(o.listing_id as string);
    const isGear = l?.kind === "gear" || !!o.held;
    const other = name(pp.get((side === "buying" ? o.seller_id : o.buyer_id) as string));
    const refunded = !!o.refunded_at || o.status === "refunded";
    if (isGear) {
      const stage = orderStage(o as never, now);
      const tone: Tone = refunded ? "gray" : o.problem_at ? "red" : stage.startsWith("Complete") || o.received_at ? "emerald" : "amber";
      out.push({
        id: o.id as string, kind: "gear", title: l?.title ?? "Gear", detail: o.delivery_method === "collection" ? "Collection" : "Delivery", other,
        amountPence: (o.total_pence as number) ?? (o.amount_pence as number) ?? null, date: (o.paid_at as string) ?? (o.created_at as string), status: stage, tone,
        href: `/marketplace/orders${side === "selling" ? "?tab=selling" : ""}`,
        problem: o.problem_at ? { open: !refunded && !o.released_at, text: (o.problem as string) ?? null, outcome: refunded ? "Refunded to the buyer" : o.released_at ? "Payment released to the seller" : null, at: o.problem_at as string } : null,
      });
    } else {
      out.push({
        id: o.id as string, kind: "digital", title: l?.title ?? "Purchase", detail: l?.kind ? l.kind.replace(/_/g, " ") : null, other,
        amountPence: (o.amount_pence as number) ?? null, date: (o.paid_at as string) ?? (o.created_at as string),
        status: refunded ? "Refunded" : side === "buying" ? "Paid: ready to download" : "Sold", tone: refunded ? "gray" : "emerald",
        href: side === "buying" && !refunded ? `/api/marketplace/download/${o.id}` : "/seller", problem: null,
      });
    }
  }

  for (const o of sOrders) {
    const st = ORDER_STATUS[o.status as string] ?? { label: String(o.status), tone: "gray" as const };
    const disputed = o.status === "disputed" || !!o.dispute_reason;
    out.push({
      id: o.id as string, kind: "service", title: (o.title as string) ?? "Service", detail: null, other: name(pp.get((side === "buying" ? o.seller_id : o.buyer_id) as string)),
      amountPence: side === "buying" ? ((o.total_pence as number) ?? null) : ((o.price_pence as number) ?? 0) - ((o.seller_fee_pence as number) ?? 0),
      date: o.created_at as string, status: st.label, tone: st.tone, href: `/services/orders/${o.id}`,
      problem: disputed ? { open: o.status === "disputed", text: (o.dispute_reason as string) ?? null, outcome: o.resolution ? String(o.resolution).replace(/^GRID decision:\s*/i, "") : null, at: (o.updated_at as string) ?? null } : null,
    });
  }

  return out.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/** Problems on my orders, as buyer or seller: open ones first. */
export async function loadProblems(userId: string) {
  const [buying, selling] = await Promise.all([loadOrders(userId, "buying"), loadOrders(userId, "selling")]);
  const tag = (side: Side) => (o: HubOrder) => ({ ...o, side });
  return [...buying.map(tag("buying")), ...selling.map(tag("selling"))]
    .filter((o) => o.problem)
    .sort((a, b) => Number(b.problem!.open) - Number(a.problem!.open) || (b.problem!.at ?? b.date).localeCompare(a.problem!.at ?? a.date));
}
