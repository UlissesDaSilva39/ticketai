// Server-only: the signed-in member's real tickets for /my-tickets.
import { createAdminClient } from "@/lib/supabase/admin";

export type MyTicket = {
  id: string; eventId: string; eventTitle: string; venue: string | null; city: string | null;
  date: string; time: string; tier: string; pricePence: number | null; banner: string | null;
  state: "valid" | "used" | "over" | "returned" | "refunded" | "cancelled" | "resold"; upcoming: boolean; startMs: number;
};

const DAY = 86400000;
export async function loadMyTickets(userId: string, now = Date.now()): Promise<MyTicket[]> {
  const admin = createAdminClient();
  const { data: tickets, error } = await admin.from("tickets").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(500);
  if (error || !tickets?.length) return [];
  const eventIds = [...new Set(tickets.map((t) => t.event_id as string).filter(Boolean))];
  const { data: events } = await admin.from("events").select("*").in("id", eventIds);
  const ev = new Map((events ?? []).map((e) => [e.id as string, e as Record<string, unknown>]));
  const venueIds = [...new Set((events ?? []).map((e) => e.venue_id as string).filter(Boolean))];
  const { data: venues } = venueIds.length ? await admin.from("venues").select("id, name, city").in("id", venueIds) : { data: [] as { id: string; name: string | null; city: string | null }[] };
  const vn = new Map((venues ?? []).map((v) => [v.id as string, v]));
  return tickets.map((t) => {
    const e = ev.get(t.event_id as string) ?? {};
    const start = e.start_date ? new Date(e.start_date as string) : null;
    const end = e.end_date ? Date.parse(e.end_date as string) : start ? start.getTime() + 0.5 * DAY : 0;
    const over = !!start && end < now;
    const status = String(t.status ?? "valid");
    const state: MyTicket["state"] = ["returned", "refunded", "cancelled", "resold"].includes(status) ? (status as MyTicket["state"])
      : t.checked_in_at || status === "used" ? "used" : over ? "over" : "valid";
    const v = e.venue_id ? vn.get(e.venue_id as string) : undefined;
    const price = t.price_pence ?? (t.price !== null && t.price !== undefined && t.price !== "" ? Math.round(Number(t.price) * 100) : null);
    return {
      id: t.id as string, eventId: t.event_id as string, eventTitle: (e.title as string) ?? "Event",
      venue: (e.venue_name as string) ?? v?.name ?? null, city: (e.venue_city as string) ?? v?.city ?? null,
      date: start ? start.toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : "Date to be announced",
      time: start ? start.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" }) : "",
      tier: (t.ticket_type as string) ?? (t.tier_name as string) ?? "General Admission",
      pricePence: Number.isFinite(price) ? (price as number) : null, banner: (e.hero_image as string) ?? null,
      state, upcoming: state === "valid", startMs: start ? start.getTime() : 0,
    };
  }).sort((a, b) => (a.upcoming === b.upcoming ? (a.upcoming ? a.startMs - b.startMs : b.startMs - a.startMs) : a.upcoming ? -1 : 1));
}
