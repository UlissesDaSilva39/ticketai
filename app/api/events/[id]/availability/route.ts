import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { soldByType, ticketsLeft } from "@/lib/tickets/availability";

export const dynamic = "force-dynamic";

// GET /api/events/<id>/availability -> { left: { "General admission": 12, "VIP": 0, "Guest list": null } }
// null = no limit. Lets the checkout page grey out sold-out tickets.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { data: ev } = await createAdminClient().from("events").select("ticket_types").eq("id", id).maybeSingle();
  if (!ev) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ left: ticketsLeft(ev.ticket_types, await soldByType(id)) }, { headers: { "cache-control": "no-store" } });
}
