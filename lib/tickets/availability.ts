import { createAdminClient } from "@/lib/supabase/admin";

// Marks ticket types that have sold out (sold_out: true), so lists never show a sold-out
// ticket's price as the "From" price (lib/fees ticketOnSale). Changes nothing in the database.

type WithTickets = { id?: unknown; ticket_types?: unknown };

export async function markSoldOut<T extends WithTickets>(events: T[]): Promise<T[]> {
  const ids = [...new Set(events.filter((e) => Array.isArray(e.ticket_types) && (e.ticket_types as { quantity?: unknown }[]).some((t) => Number(t?.quantity) > 0)).map((e) => String(e.id)))].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!ids.length) return events;
  const { data, error } = await createAdminClient().from("tickets").select("event_id, ticket_type").in("event_id", ids).neq("status", "cancelled").limit(100000);
  if (error || !data) return events;
  const sold = new Map<string, number>();
  for (const r of data) {
    const k = `${r.event_id}|${r.ticket_type ?? ""}`;
    sold.set(k, (sold.get(k) ?? 0) + 1);
  }
  for (const e of events) {
    if (!Array.isArray(e.ticket_types)) continue;
    e.ticket_types = (e.ticket_types as Record<string, unknown>[]).map((t) => {
      const q = Number(t?.quantity);
      return q > 0 && (sold.get(`${e.id}|${t?.name ?? ""}`) ?? 0) >= q ? { ...t, sold_out: true } : t;
    });
  }
  return events;
}

/** Tickets sold per ticket type for one event (cancelled tickets don't count). */
export async function soldByType(eventId: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) return out;
  const { data, error } = await createAdminClient().from("tickets").select("ticket_type").eq("event_id", eventId).neq("status", "cancelled").limit(100000);
  if (error) return out;
  for (const r of data ?? []) out.set(String(r.ticket_type ?? ""), (out.get(String(r.ticket_type ?? "")) ?? 0) + 1);
  return out;
}

/** How many of each ticket type are left (null = no limit), for the checkout page. */
export function ticketsLeft(types: unknown, sold: Map<string, number>): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const t of Array.isArray(types) ? (types as { name?: unknown; quantity?: unknown }[]) : []) {
    const q = t?.quantity === undefined || t?.quantity === null || t?.quantity === "" ? null : Number(t.quantity);
    out[String(t?.name ?? "")] = q === null || !Number.isFinite(q) ? null : Math.max(0, q - (sold.get(String(t?.name ?? "")) ?? 0));
  }
  return out;
}
