// Server-only: Writers Room songs on GRID Licensing, and how each sale is split.
// Licence income is split by the split sheet in force when the sale was paid
// (writer_listing_splits), so later changes never rewrite earlier sales.
import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
type Deal = { id: string; listing_id: string; amount_pence: number; paid_at: string | null };
// null = the Writers Room tables don't exist yet (nothing to adjust); any other database error is thrown,
// so the caller can be cautious instead of paying a Lead Writer everyone's share.
const MISSING = new Set(["42P01", "PGRST205", "PGRST200"]);
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: { code?: string; message?: string } | null }>) => {
  const r = await q;
  if (!r.error) return r.data ?? [];
  if (MISSING.has(String(r.error.code ?? "")) || /does not exist|Could not find the table/i.test(String(r.error.message ?? ""))) return null;
  throw new Error(`writers licensing: ${r.error.message ?? "query failed"}`);
};

/** Whole pence for each writer; rounding pennies go to the Lead Writer so the total always matches. */
export function splitPence(amount: number, shares: { userId: string; pct: number }[], leadId: string): Map<string, number> {
  const out = new Map<string, number>();
  let given = 0;
  for (const s of shares) { const p = Math.floor((amount * Math.round(s.pct * 100)) / 10000); out.set(s.userId, p); given += p; }
  const rest = amount - given;
  if (rest) { const to = out.has(leadId) ? leadId : shares[0]?.userId; if (to) out.set(to, (out.get(to) ?? 0) + rest); }
  return out;
}

type SplitRule = { listing_id: string; sheet_id: string; effective_from: string };
function ruleFor(rules: SplitRule[], listingId: string, paidAt: string | null): SplitRule | null {
  const mine = rules.filter((r) => r.listing_id === listingId).sort((a, b) => String(b.effective_from ?? "").localeCompare(String(a.effective_from ?? "")));
  if (!mine.length) return null;
  const at = paidAt ?? new Date().toISOString();
  return mine.find((r) => String(r.effective_from ?? "") <= at) ?? mine[mine.length - 1];
}

/**
 * Adjusts a member's licence income for Writers Room songs:
 *  - deals they sold as Lead Writer are reduced to their own share;
 *  - deals on songs where they're a co-writer (sold by someone else) add their share.
 * Returns null when nothing changes (no Writers Room listings, or tables not created yet).
 */
export async function writerLicenceIncome(db: SupabaseClient, userId: string, ownDeals: Deal[]): Promise<{ own: Deal[]; extra: Deal[] } | null> {
  const mySheets = await quiet(db.from("writer_split_shares").select("sheet_id").eq("user_id", userId));
  if (mySheets === null) return null;
  const ownListingIds = [...new Set(ownDeals.map((d) => d.listing_id))];
  const [rulesOwn, rulesMine] = await Promise.all([
    ownListingIds.length ? quiet(db.from("writer_listing_splits").select("listing_id, sheet_id, effective_from").in("listing_id", ownListingIds)) : Promise.resolve([] as Row[]),
    mySheets.length ? quiet(db.from("writer_listing_splits").select("listing_id, sheet_id, effective_from").in("sheet_id", [...new Set(mySheets.map((s) => s.sheet_id as string))])) : Promise.resolve([] as Row[]),
  ]);
  if (rulesOwn === null || rulesMine === null) return null;
  const otherListingIds = [...new Set(rulesMine.map((r) => r.listing_id as string))].filter((l) => !ownListingIds.includes(l));
  if (!rulesOwn.length && !otherListingIds.length) return null;

  const [otherDeals, otherRules, listingRows] = await Promise.all([
    otherListingIds.length ? quiet(db.from("licence_deals").select("id, listing_id, amount_pence, paid_at, seller_id").in("listing_id", otherListingIds).eq("status", "active")) : Promise.resolve([] as Row[]),
    otherListingIds.length ? quiet(db.from("writer_listing_splits").select("listing_id, sheet_id, effective_from").in("listing_id", otherListingIds)) : Promise.resolve([] as Row[]),
    quiet(db.from("writer_song_listings").select("listing_id, lead_id").in("listing_id", [...ownListingIds, ...otherListingIds])),
  ]);
  const rules = [...(rulesOwn ?? []), ...(otherRules ?? [])] as unknown as SplitRule[];
  const leadOf = new Map((listingRows ?? []).map((l) => [l.listing_id as string, l.lead_id as string]));
  const sheetIds = [...new Set(rules.map((r) => r.sheet_id))];
  const shareRows = sheetIds.length ? (await quiet(db.from("writer_split_shares").select("sheet_id, user_id, share_pct").in("sheet_id", sheetIds))) ?? [] : [];
  const sharesOf = (sheetId: string) => shareRows.filter((s) => s.sheet_id === sheetId).map((s) => ({ userId: s.user_id as string, pct: Number(s.share_pct) }));
  const portion = (d: Deal) => {
    const rule = ruleFor(rules, d.listing_id, d.paid_at);
    if (!rule) return null;
    return splitPence(d.amount_pence, sharesOf(rule.sheet_id), leadOf.get(d.listing_id) ?? "").get(userId) ?? 0;
  };
  const own = ownDeals.map((d) => { const p = portion(d); return p === null ? d : { ...d, amount_pence: p }; }).filter((d) => d.amount_pence > 0);
  const extra = (otherDeals ?? []).filter((d) => d.seller_id !== userId).map((d) => {
    const deal = { id: d.id as string, listing_id: d.listing_id as string, amount_pence: d.amount_pence as number, paid_at: (d.paid_at as string) ?? null };
    return { ...deal, amount_pence: portion(deal) ?? 0 };
  }).filter((d) => d.amount_pence > 0);
  return { own, extra };
}

/** For the buyer's licence: "Lead, as Lead Writer for the writers on the GRID split sheet (A 50%, B 50%)". */
export async function writerLicensorName(db: SupabaseClient, listingId: string, leadName: string): Promise<string | null> {
  try {
    const rules = await quiet(db.from("writer_listing_splits").select("listing_id, sheet_id, effective_from").eq("listing_id", listingId));
    if (!rules || !rules.length) return null;
    const rule = ruleFor(rules as unknown as SplitRule[], listingId, null)!;
    const shares = (await quiet(db.from("writer_split_shares").select("user_id, share_pct").eq("sheet_id", rule.sheet_id))) ?? [];
    if (!shares.length) return null;
    const names = (await quiet(db.from("profiles").select("id, full_name, username").in("id", shares.map((s) => s.user_id as string)))) ?? [];
    const nm = (id: string) => { const p = names.find((x) => x.id === id); const f = p?.full_name as string | undefined; return (f && !f.includes("@") ? f : (p?.username as string)) || "a writer"; };
    const list = shares.map((s) => `${nm(s.user_id as string)} ${Number(s.share_pct).toFixed(Number(s.share_pct) % 1 ? 2 : 0)}%`).join(", ");
    return `${leadName}, as Lead Writer acting for all the writers on the Track's signed GRID split sheet (${list}), each of whom has agreed in a signed GRID Co-Writing & Split Agreement that this licence may be granted as a one-stop licence and is paid their share of the Licence Fee`;
  } catch {
    return null;
  }
}

/** Per listing: what this member earned, all writers' total, and number of sales. */
export async function listingIncome(db: SupabaseClient, userId: string, listingIds: string[]): Promise<Map<string, { mine: number; total: number; sales: number }>> {
  const out = new Map<string, { mine: number; total: number; sales: number }>();
  if (!listingIds.length) return out;
  try {
    const [deals, rules, leads] = await Promise.all([
      quiet(db.from("licence_deals").select("id, listing_id, amount_pence, paid_at").in("listing_id", listingIds).eq("status", "active")),
      quiet(db.from("writer_listing_splits").select("listing_id, sheet_id, effective_from").in("listing_id", listingIds)),
      quiet(db.from("writer_song_listings").select("listing_id, lead_id").in("listing_id", listingIds)),
    ]);
    if (!deals || !rules) return out;
    const sheetIds = [...new Set(rules.map((r) => r.sheet_id as string))];
    const shareRows = sheetIds.length ? (await quiet(db.from("writer_split_shares").select("sheet_id, user_id, share_pct").in("sheet_id", sheetIds))) ?? [] : [];
    const leadOf = new Map((leads ?? []).map((l) => [l.listing_id as string, l.lead_id as string]));
    for (const d of deals) {
      const lid = d.listing_id as string;
      const cur = out.get(lid) ?? { mine: 0, total: 0, sales: 0 };
      const rule = ruleFor(rules as unknown as SplitRule[], lid, (d.paid_at as string) ?? null);
      const shares = rule ? shareRows.filter((s) => s.sheet_id === rule.sheet_id).map((s) => ({ userId: s.user_id as string, pct: Number(s.share_pct) })) : [];
      cur.mine += splitPence(d.amount_pence as number, shares, leadOf.get(lid) ?? "").get(userId) ?? 0;
      cur.total += d.amount_pence as number;
      cur.sales += 1;
      out.set(lid, cur);
    }
  } catch { /* show nothing rather than a wrong number */ }
  return out;
}
