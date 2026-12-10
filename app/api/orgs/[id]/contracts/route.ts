import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TEMPLATES } from "@/lib/orgs/contracts";
import { UUID } from "@/lib/orgs/calendar";
import { orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// POST /api/orgs/<id>/contracts { title, contact_id, booking_id, template } : start a contract (members and up).
// A template becomes version 1, filled in from the organisation, contact and booking.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await orgGate((await params).id, "edit");
  if ("res" in g) return g.res;
  const b = await req.json().catch(() => ({}));
  const title = typeof b.title === "string" ? b.title.trim().replace(/\s+/g, " ").slice(0, 160) : "";
  if (!title) return NextResponse.json({ error: "Give the contract a title." }, { status: 400 });
  const admin = createAdminClient();
  const contactId = typeof b.contact_id === "string" && UUID.test(b.contact_id) ? b.contact_id : null;
  const bookingId = typeof b.booking_id === "string" && UUID.test(b.booking_id) ? b.booking_id : null;
  const [{ data: ct }, { data: bk }] = await Promise.all([
    contactId ? admin.from("org_contacts").select("name, company").eq("id", contactId).eq("org_id", g.m.org.id).maybeSingle() : Promise.resolve({ data: null }),
    bookingId ? admin.from("org_bookings").select("starts_at, location, fee_pence, title").eq("id", bookingId).eq("org_id", g.m.org.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if ((contactId && !ct) || (bookingId && !bk)) return NextResponse.json({ error: "That contact or booking isn't in this organisation." }, { status: 400 });
  const tpl = TEMPLATES.find((t) => t.id === b.template) ?? TEMPLATES[0];
  const body = tpl.body({
    org: g.m.org.name, other: ct ? [ct.name, ct.company].filter(Boolean).join(", ") : "[name]",
    date: bk ? new Date(bk.starts_at).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "[date]",
    venue: bk?.location ?? "[venue]", fee: bk?.fee_pence != null ? `£${(bk.fee_pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2 })}` : "[fee]",
  });
  const { data: k, error } = await admin.from("org_contracts").insert({ org_id: g.m.org.id, title, status: "draft", contact_id: contactId, booking_id: bookingId, created_by: g.user.id, current_version: body ? 1 : 0 }).select("id").single();
  if (error || !k) return NextResponse.json({ error: "Contracts aren't switched on yet." }, { status: 503 });
  if (body) await admin.from("org_contract_versions").insert({ org_id: g.m.org.id, contract_id: k.id, version: 1, body, note: `Started from the ${tpl.label.toLowerCase()} template`, author_id: g.user.id });
  await logOrg(g.m.org.id, g.user.id, "contract.create", null, { title });
  return NextResponse.json({ id: k.id });
}
