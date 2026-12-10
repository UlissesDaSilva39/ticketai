import { createAdminClient } from "@/lib/supabase/admin";

const OPEN = ["awaiting_seller", "awaiting_buyer", "under_review"];

/** Sales left out of a seller's balance while a problem case is open on them (downloads, merch, licences, stems). */
export async function frozenSales(sellerId: string): Promise<Set<string>> {
  const { data, error } = await createAdminClient().from("problem_cases").select("order_id").eq("seller_id", sellerId).in("status", OPEN).in("order_kind", ["digital", "licence", "stems"]);
  return new Set(error ? [] : (data ?? []).map((r) => r.order_id as string)); // table not created yet: nothing frozen
}
