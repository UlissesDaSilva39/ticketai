import { entitlement } from "@/lib/entitlements/server";

// Each seller's GRID fee rate (10%, or 5% with Premium), from the same plan engine checkout uses,
// so prices shown with the fee included match what buyers are charged.
export async function sellerFeeRates(sellerIds: (string | null | undefined)[]): Promise<Map<string, number>> {
  const ids = [...new Set(sellerIds.filter((x): x is string => typeof x === "string" && x.length > 0))].slice(0, 300);
  const rates = await Promise.all(ids.map((id) => entitlement(id, "seller_fee_rate").catch(() => null)));
  const out = new Map<string, number>();
  ids.forEach((id, i) => { const r = rates[i]; if (typeof r === "number" && Number.isFinite(r)) out.set(id, r); });
  return out;
}
