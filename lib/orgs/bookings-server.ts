// Server-only: clash lookup for a booking.
import { createAdminClient } from "@/lib/supabase/admin";
import { clashes, type Slot } from "./calendar";

export async function findClashes(orgId: string, c: { id?: string; starts_at: string; ends_at: string; resource: string | null; status: string }) {
  if (!c.resource || c.status === "cancelled") return [];
  const { data } = await createAdminClient().from("org_bookings").select("id, title, starts_at, ends_at, resource, status")
    .eq("org_id", orgId).neq("status", "cancelled").lt("starts_at", c.ends_at).gt("ends_at", c.starts_at).limit(200);
  return clashes(c, (data ?? []) as Slot[]);
}
