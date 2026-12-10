// Server-only: merch linked to a song. When the seller turns on sharing, each sale paid while sharing
// is on is split by the song's signed split sheet in force at the time of the sale (like licence sales).
// Sales before sharing was turned on, after it was turned off, or with no signed split stay with the seller.
import type { SupabaseClient } from "@supabase/supabase-js";
import { splitPence } from "./licensing";
import { merchRuleFor, type MerchPeriod, type SignedSheet } from "./room-core";

type Row = Record<string, unknown>;
type Order = { id: string; listing_id: string; amount_pence: number; paid_at: string | null };
const MISSING = new Set(["42P01", "PGRST205", "PGRST200"]);
// null = tables not created yet; other errors throw so callers can be cautious.
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: { code?: string; message?: string } | null }>) => {
  const r = await q;
  if (!r.error) return r.data ?? [];
  if (MISSING.has(String(r.error.code ?? "")) || /does not exist|Could not find the table/i.test(String(r.error.message ?? ""))) return null;
  throw new Error(`writers merch: ${r.error.message ?? "query failed"}`);
};

async function signedSheets(db: SupabaseClient, songIds: string[]): Promise<SignedSheet[]> {
  if (!songIds.length) return [];
  const sheets = ((await quiet(db.from("writer_split_sheets").select("id, song_id, locked_at").in("song_id", songIds).not("locked_at", "is", null))) ?? []).filter((s) => s.locked_at);
  if (!sheets.length) return [];
  const shares = (await quiet(db.from("writer_split_shares").select("sheet_id, user_id, share_pct").in("sheet_id", sheets.map((s) => s.id as string)))) ?? [];
  return sheets.map((s) => ({ id: s.id as string, song_id: s.song_id as string, locked_at: s.locked_at as string, shares: shares.filter((x) => x.sheet_id === s.id).map((x) => ({ userId: x.user_id as string, pct: Number(x.share_pct) })) }));
}

/**
 * Adjusts a member's merch income: their own shared sales drop to their share, and sales of
 * co-writers' shared merch add theirs. null when nothing is shared (or the tables don't exist yet).
 */
export async function writerMerchIncome(db: SupabaseClient, userId: string, ownOrders: Order[]): Promise<{ own: Order[]; extra: Order[] } | null> {
  const ownListingIds = [...new Set(ownOrders.map((o) => o.listing_id))];
  const ownPeriods = ownListingIds.length ? await quiet(db.from("writer_merch_shares").select("listing_id, song_id, starts_at, ends_at").in("listing_id", ownListingIds)) : [];
  if (ownPeriods === null) return null;
  // Songs where this member is on a split sheet: their co-writers' shared merch may pay them.
  const myShareRows = (await quiet(db.from("writer_split_shares").select("sheet_id").eq("user_id", userId))) ?? [];
  const mySheetIds = [...new Set(myShareRows.map((r) => r.sheet_id as string))];
  const mySongs = mySheetIds.length ? [...new Set(((await quiet(db.from("writer_split_sheets").select("song_id").in("id", mySheetIds))) ?? []).map((r) => r.song_id as string))] : [];
  const otherPeriods = mySongs.length ? ((await quiet(db.from("writer_merch_shares").select("listing_id, song_id, starts_at, ends_at").in("song_id", mySongs))) ?? []) : [];
  const periods = [...ownPeriods, ...otherPeriods] as unknown as MerchPeriod[];
  if (!periods.length) return null;

  const otherListingIds = [...new Set(otherPeriods.map((p) => p.listing_id as string))].filter((l) => !ownListingIds.includes(l));
  const [otherOrders, sellers] = await Promise.all([
    otherListingIds.length ? quiet(db.from("marketplace_orders").select("id, listing_id, amount_pence, paid_at, seller_id").in("listing_id", otherListingIds).eq("status", "paid")) : Promise.resolve([] as Row[]),
    otherListingIds.length ? quiet(db.from("marketplace_listings").select("id, seller_id").in("id", otherListingIds)) : Promise.resolve([] as Row[]),
  ]);
  const sellerOf = new Map((sellers ?? []).map((l) => [l.id as string, l.seller_id as string]));
  const sheets = await signedSheets(db, [...new Set(periods.map((p) => p.song_id))]);

  const own = ownOrders
    .map((o) => {
      const rule = merchRuleFor({ ...o, sellerId: userId }, periods, sheets);
      return rule ? { ...o, amount_pence: splitPence(o.amount_pence, rule.shares, userId).get(userId) ?? 0 } : o;
    })
    .filter((o) => o.amount_pence > 0);
  const extra = (otherOrders ?? [])
    .filter((o) => o.seller_id !== userId)
    .map((o) => {
      const seller = (o.seller_id as string) ?? sellerOf.get(o.listing_id as string) ?? "";
      const order = { id: `${o.id}:share`, listing_id: o.listing_id as string, amount_pence: Number(o.amount_pence) || 0, paid_at: (o.paid_at as string) ?? null };
      const rule = merchRuleFor({ ...order, sellerId: seller }, periods, sheets);
      return { ...order, amount_pence: rule ? splitPence(order.amount_pence, rule.shares, seller).get(userId) ?? 0 : 0 };
    })
    .filter((o) => o.amount_pence > 0);
  return { own, extra };
}

export type SongMerch = { listingId: string; title: string; pricePence: number; sold: number; sellerId: string; shared: boolean; coverUrl: string | null };

/** Merch linked to a song: what sold, and how much of it was paid to each writer by the split. */
export async function songMerch(db: SupabaseClient, songId: string): Promise<{ items: SongMerch[]; perUser: Map<string, number>; sharedPence: number }> {
  const out = { items: [] as SongMerch[], perUser: new Map<string, number>(), sharedPence: 0 };
  try {
    const links = (await quiet(db.from("writer_merch_links").select("listing_id").eq("song_id", songId))) ?? [];
    if (!links.length) return out;
    const ids = links.map((l) => l.listing_id as string);
    const [listings, orders, periods] = await Promise.all([
      quiet(db.from("marketplace_listings").select("id, title, price_pence, seller_id, cover_url").in("id", ids)),
      quiet(db.from("marketplace_orders").select("id, listing_id, amount_pence, paid_at").in("listing_id", ids).eq("status", "paid")),
      quiet(db.from("writer_merch_shares").select("listing_id, song_id, starts_at, ends_at").eq("song_id", songId)),
    ]);
    const sheets = await signedSheets(db, [songId]);
    for (const l of listings ?? []) {
      const mine = (orders ?? []).filter((o) => o.listing_id === l.id);
      out.items.push({
        listingId: l.id as string,
        title: String(l.title ?? "Merch"),
        pricePence: Number(l.price_pence) || 0,
        sold: mine.length,
        sellerId: l.seller_id as string,
        shared: (periods ?? []).some((p) => p.listing_id === l.id && !p.ends_at),
        coverUrl: (l.cover_url as string) ?? null,
      });
      for (const o of mine) {
        const rule = merchRuleFor({ listing_id: o.listing_id as string, paid_at: (o.paid_at as string) ?? null, sellerId: l.seller_id as string }, (periods ?? []) as unknown as MerchPeriod[], sheets);
        if (!rule) continue;
        out.sharedPence += Number(o.amount_pence) || 0;
        for (const [u, p] of splitPence(Number(o.amount_pence) || 0, rule.shares, l.seller_id as string)) out.perUser.set(u, (out.perUser.get(u) ?? 0) + p);
      }
    }
  } catch {
    /* show nothing rather than a wrong number */
  }
  return out;
}
