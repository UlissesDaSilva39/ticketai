// Server-only: how licence sales of official remixes are split between the
// original artist (who owns the listing) and the remixer.
import type { SupabaseClient } from "@supabase/supabase-js";
import { remixSplit } from "./terms";

type Row = Record<string, unknown>;
type Deal = { id: string; listing_id: string; amount_pence: number; paid_at: string | null };
const MISSING = new Set(["42P01", "PGRST205", "PGRST200"]);
// null = the remix tables don't exist yet; any other error is thrown so the caller holds income back.
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: { code?: string; message?: string } | null }>) => {
  const r = await q;
  if (!r.error) return r.data ?? [];
  if (MISSING.has(String(r.error.code ?? "")) || /does not exist|Could not find the table/i.test(String(r.error.message ?? ""))) return null;
  throw new Error(`remix licensing: ${r.error.message ?? "query failed"}`);
};

/**
 * Official remixes: the artist's own deals are cut to their share, and the remixer
 * gets their share of deals the artist sold. Returns null when nothing changes.
 */
export async function remixLicenceIncome(db: SupabaseClient, userId: string, ownDeals: Deal[]): Promise<{ own: Deal[]; extra: Deal[] } | null> {
  const ownIds = [...new Set(ownDeals.map((d) => d.listing_id))];
  const [asArtist, asRemixer] = await Promise.all([
    ownIds.length ? quiet(db.from("remix_listings").select("listing_id, artist_id, remixer_id, artist_pct").in("listing_id", ownIds)) : Promise.resolve([] as Row[]),
    quiet(db.from("remix_listings").select("listing_id, artist_id, remixer_id, artist_pct").eq("remixer_id", userId)),
  ]);
  if (asArtist === null || asRemixer === null) return null;
  if (!asArtist.length && !asRemixer.length) return null;
  const pctOf = new Map(asArtist.map((r) => [r.listing_id as string, Number(r.artist_pct)]));
  const own = ownDeals.map((d) => {
    const pct = pctOf.get(d.listing_id);
    return pct === undefined ? d : { ...d, amount_pence: remixSplit(d.amount_pence, pct).artist };
  }).filter((d) => d.amount_pence > 0);
  const theirs = asRemixer.filter((r) => r.artist_id !== userId);
  let extra: Deal[] = [];
  if (theirs.length) {
    const deals = await quiet(db.from("licence_deals").select("id, listing_id, amount_pence, paid_at").in("listing_id", theirs.map((r) => r.listing_id as string)).eq("status", "active"));
    if (deals === null) return { own, extra };
    const pct = new Map(theirs.map((r) => [r.listing_id as string, Number(r.artist_pct)]));
    extra = deals.map((d) => ({ id: d.id as string, listing_id: d.listing_id as string, amount_pence: remixSplit(d.amount_pence as number, pct.get(d.listing_id as string) ?? 50).remixer, paid_at: (d.paid_at as string) ?? null }))
      .filter((d) => d.amount_pence > 0);
  }
  return { own, extra };
}
