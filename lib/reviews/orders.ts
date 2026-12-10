import { createAdminClient } from "@/lib/supabase/admin";
import { inWindow, type Direction, type ReviewKind } from "./core";

// Completed orders that can be reviewed, for every kind of sale on GRID.
// "Completed" = the buyer has (or has had time to use) what they paid for.

export type Reviewable = {
  kind: ReviewKind; id: string; title: string; buyerId: string; sellerId: string;
  completedAt: string | null; refunded: boolean;
};

type Row = Record<string, unknown>;
const DAY = 86400000;
const plusDay = (iso: unknown) => (iso ? new Date(Date.parse(String(iso)) + DAY).toISOString() : null);
const quiet = async (q: PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[]> => { const r = await q; return r.error ? [] : ((r.data as Row[]) ?? []); };

async function titles(table: string, col: string, ids: unknown[]) {
  const list = [...new Set(ids.filter(Boolean).map(String))];
  if (!list.length) return new Map<string, string>();
  return new Map((await quiet(createAdminClient().from(table).select(`id, ${col}`).in("id", list))).map((r) => [String(r.id), String(r[col] ?? "")]));
}

/** Orders where this member is the buyer or the seller (or everyone's, with userId null), completed within the review window. */
export async function completedOrders(userId: string | null, opts: { side?: "buyer" | "seller"; since?: string } = {}): Promise<Reviewable[]> {
  const admin = createAdminClient();
  const since = opts.since ?? new Date(Date.now() - 62 * DAY).toISOString();
  // Limit to this member's orders (as buyer, seller or either); with no member, everyone's.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- PostgREST builders of different tables
  const scope = (q: any, buyerCol: string, sellerCol: string) => (!userId ? q : q.or(opts.side === "buyer" ? `${buyerCol}.eq.${userId}` : opts.side === "seller" ? `${sellerCol}.eq.${userId}` : `${buyerCol}.eq.${userId},${sellerCol}.eq.${userId}`));
  const [mkt, svc, lic, stems, uses, awards] = await Promise.all([
    quiet(scope(admin.from("marketplace_orders").select("id, listing_id, buyer_id, seller_id, status, held, paid_at, received_at, released_at, refunded_at"), "buyer_id", "seller_id").in("status", ["paid", "refunded"]).gte("paid_at", since).limit(500)),
    quiet(scope(admin.from("service_orders").select("id, title, buyer_id, seller_id, status, completed_at"), "buyer_id", "seller_id").in("status", ["completed", "refunded"]).gte("completed_at", since).limit(500)),
    quiet(scope(admin.from("licence_deals").select("id, listing_id, buyer_id, seller_id, status, paid_at"), "buyer_id", "seller_id").in("status", ["active", "refunded"]).gte("paid_at", since).limit(500)),
    quiet(scope(admin.from("remix_purchases").select("id, track_id, buyer_id, seller_id, status, paid_at"), "buyer_id", "seller_id").in("status", ["paid", "refunded"]).gte("paid_at", since).limit(500)),
    quiet(scope(admin.from("compose_part_uses").select("id, listing_id, buyer_id, composer_id, status, paid_at"), "buyer_id", "composer_id").eq("status", "paid").gte("paid_at", since).limit(500)),
    quiet(scope(admin.from("compose_requests").select("id, title, requester_id, composer_id, status, awarded_at"), "requester_id", "composer_id").eq("status", "awarded").gte("awarded_at", since).limit(500)),
  ]);
  const [listT, licT, trackT, partT] = await Promise.all([
    titles("marketplace_listings", "title", mkt.map((o) => o.listing_id)),
    titles("licence_listings", "track_title", lic.map((o) => o.listing_id)),
    titles("remix_tracks", "title", stems.map((o) => o.track_id)),
    titles("compose_library", "title", uses.map((o) => o.listing_id)),
  ]);
  const out: Reviewable[] = [];
  for (const o of mkt) {
    const held = !!o.held;
    out.push({ kind: held ? "gear" : "digital", id: String(o.id), title: listT.get(String(o.listing_id)) || (held ? "Gear" : "Purchase"), buyerId: String(o.buyer_id), sellerId: String(o.seller_id),
      completedAt: held ? ((o.released_at ?? o.received_at ?? o.refunded_at) as string | null) : plusDay(o.paid_at), refunded: o.status === "refunded" });
  }
  for (const o of svc) out.push({ kind: "service", id: String(o.id), title: String(o.title ?? "Service"), buyerId: String(o.buyer_id), sellerId: String(o.seller_id), completedAt: (o.completed_at as string) ?? null, refunded: o.status === "refunded" });
  for (const o of lic) out.push({ kind: "licence", id: String(o.id), title: `Licence: ${licT.get(String(o.listing_id)) || "track"}`, buyerId: String(o.buyer_id), sellerId: String(o.seller_id), completedAt: plusDay(o.paid_at), refunded: o.status === "refunded" });
  for (const o of stems) out.push({ kind: "stems", id: String(o.id), title: `Stems: ${trackT.get(String(o.track_id)) || "track"}`, buyerId: String(o.buyer_id), sellerId: String(o.seller_id), completedAt: plusDay(o.paid_at), refunded: o.status === "refunded" });
  for (const o of uses) out.push({ kind: "compose_use", id: String(o.id), title: `Part: ${partT.get(String(o.listing_id)) || "Compose Room part"}`, buyerId: String(o.buyer_id), sellerId: String(o.composer_id), completedAt: plusDay(o.paid_at), refunded: false });
  for (const o of awards) if (o.composer_id) out.push({ kind: "compose_award", id: String(o.id), title: `Parts wanted: ${o.title}`, buyerId: String(o.requester_id), sellerId: String(o.composer_id), completedAt: (o.awarded_at as string) ?? null, refunded: false });
  return out.filter((o) => o.buyerId !== o.sellerId && inWindow(o.completedAt));
}

/** One order, if this member is on it and it can be reviewed now. */
export async function reviewableOrder(userId: string, kind: ReviewKind, id: string): Promise<(Reviewable & { direction: Direction }) | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const all = await completedOrders(userId, { since: new Date(Date.now() - 62 * DAY).toISOString() });
  const o = all.find((x) => x.kind === kind && x.id === id);
  if (!o) return null;
  return { ...o, direction: o.buyerId === userId ? "buyer_to_seller" : "seller_to_buyer" };
}
