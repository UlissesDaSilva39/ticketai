// Server-only: scheduled price and fee changes, cached for a minute per server.
import { createAdminClient } from "@/lib/supabase/admin";
import { LOCK_MONTHS, type TermsChange } from "./terms-core";

let cache: { at: number; rows: TermsChange[] } | null = null;
const TTL = 60_000;

/** Changes that are coming or still inside their 12-month lock (cancelled ones left out). */
export async function liveChanges(): Promise<TermsChange[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.rows;
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - LOCK_MONTHS - 1);
  const { data, error } = await createAdminClient()
    .from("terms_changes")
    .select("id, subject, plan, old_value, new_value, effective_at, summary, created_at, cancelled_at")
    .is("cancelled_at", null)
    .gte("effective_at", since.toISOString())
    .order("effective_at", { ascending: true });
  // Table not created yet: no changes.
  const rows = error ? [] : ((data ?? []) as TermsChange[]).map((r) => ({ ...r, old_value: Number(r.old_value), new_value: Number(r.new_value) }));
  cache = { at: Date.now(), rows };
  return rows;
}

export function clearTermsCache() {
  cache = null;
}

/** When the member's account was created (their terms are locked from then). */
export async function joinedAt(userId: string): Promise<Date | null> {
  const { data } = await createAdminClient().from("profiles").select("created_at").eq("id", userId).maybeSingle();
  return data?.created_at ? new Date(data.created_at as string) : null;
}
