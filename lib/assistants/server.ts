// Server-only helpers for the AI assistants.
import { createAdminClient } from "@/lib/supabase/admin";

/** How many drafts this member has made since midnight (UK time). */
export async function usedToday(userId: string) {
  const start = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" }) + "T00:00:00Z");
  const { count } = await createAdminClient().from("assistant_runs").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", start.toISOString());
  return count ?? 0;
}
