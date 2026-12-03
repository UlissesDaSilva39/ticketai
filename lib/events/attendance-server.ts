// Server-only: loads an event's tickets for its organizer's attendance report.
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** null = not logged in; "forbidden" = not your event or doesn't exist. */
export async function loadAttendance(eventId: string) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  if (!UUID.test(eventId)) return "forbidden" as const;
  const admin = createAdminClient();
  const { data: event } = await admin.from("events").select("id, title, start_date, venue_name, organizer_id").eq("id", eventId).maybeSingle();
  if (!event || event.organizer_id !== user.id) return "forbidden" as const;
  const { data: tickets } = await admin.from("tickets").select("id, ticket_type, price, status, checked_in_at").eq("event_id", eventId).limit(20000);
  return { event, tickets: (tickets ?? []) as { id: string; ticket_type: string | null; price: number | null; status: string | null; checked_in_at: string | null }[] };
}
