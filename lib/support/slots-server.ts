// Server-only: open call times from the database.
import { createAdminClient } from "@/lib/supabase/admin";
import { openSlots, type Availability } from "./schedule";

/** The team's open call times for the next two weeks, from the hours set in Admin → Support. */
export async function loadOpenSlots(now = new Date()) {
  const admin = createAdminClient();
  const [{ data: hours, error }, { data: booked }] = await Promise.all([
    admin.from("support_availability").select("weekday, start_time, end_time, slot_minutes, active"),
    admin.from("support_bookings").select("starts_at").eq("status", "booked").gte("starts_at", now.toISOString()),
  ]);
  if (error) throw new Error(error.message);
  const h = (hours ?? []) as Availability[];
  return { hours: h, slots: openSlots(h, (booked ?? []).map((r) => r.starts_at as string), now) };
}
