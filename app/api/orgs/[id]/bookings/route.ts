import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkBooking } from "@/lib/orgs/calendar";
import { orgGate } from "@/lib/orgs/gate";
import { findClashes } from "@/lib/orgs/bookings-server";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// POST /api/orgs/<id>/bookings { …, force } : add to the calendar (members and up).
// If it double-books the same artist/room/person, answers 409 with the clashes unless force is true.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await orgGate((await params).id, "edit");
  if ("res" in g) return g.res;
  const b = await req.json().catch(() => ({}));
  const c = checkBooking(b);
  if ("error" in c) return NextResponse.json({ error: c.error }, { status: 400 });
  const admin = createAdminClient();
  if (c.row.contact_id) {
    const { data: ct } = await admin.from("org_contacts").select("id").eq("id", c.row.contact_id).eq("org_id", g.m.org.id).maybeSingle();
    if (!ct) return NextResponse.json({ error: "That contact isn't in this organisation." }, { status: 400 });
  }
  const clash = await findClashes(g.m.org.id, c.row);
  if (clash.length && b.force !== true) return NextResponse.json({ error: "This double-books " + c.row.resource + ".", clashes: clash.map((x) => ({ id: x.id, title: x.title, starts_at: x.starts_at, status: x.status })) }, { status: 409 });
  const { data, error } = await admin.from("org_bookings").insert({ ...c.row, org_id: g.m.org.id, created_by: g.user.id }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "The calendar isn't switched on yet." }, { status: 503 });
  await logOrg(g.m.org.id, g.user.id, "booking.create", null, { title: c.row.title, clash: clash.length > 0 });
  return NextResponse.json({ id: data.id });
}
