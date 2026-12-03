import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkBooking, UUID } from "@/lib/orgs/calendar";
import { orgGate } from "@/lib/orgs/gate";
import { findClashes } from "@/lib/orgs/bookings-server";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// PATCH /api/orgs/<id>/bookings/<bid> : edit (same clash rule as adding).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; bid: string }> }) {
  const { id, bid } = await params;
  const g = await orgGate(id, "edit");
  if ("res" in g) return g.res;
  if (!UUID.test(bid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const c = checkBooking(b);
  if ("error" in c) return NextResponse.json({ error: c.error }, { status: 400 });
  const admin = createAdminClient();
  const { data: cur } = await admin.from("org_bookings").select("status, title").eq("id", bid).eq("org_id", g.m.org.id).maybeSingle();
  if (!cur) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const clash = await findClashes(g.m.org.id, { ...c.row, id: bid });
  if (clash.length && b.force !== true) return NextResponse.json({ error: "This double-books " + c.row.resource + ".", clashes: clash.map((x) => ({ id: x.id, title: x.title, starts_at: x.starts_at, status: x.status })) }, { status: 409 });
  const { error } = await admin.from("org_bookings").update({ ...c.row, updated_at: new Date().toISOString() }).eq("id", bid);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  if (cur.status !== c.row.status) await logOrg(g.m.org.id, g.user.id, `booking.${c.row.status}`, null, { title: c.row.title });
  return NextResponse.json({ ok: true });
}

// DELETE /api/orgs/<id>/bookings/<bid> : remove from the calendar (members and up).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; bid: string }> }) {
  const { id, bid } = await params;
  const g = await orgGate(id, "edit");
  if ("res" in g) return g.res;
  if (!UUID.test(bid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { data } = await createAdminClient().from("org_bookings").delete().eq("id", bid).eq("org_id", g.m.org.id).select("title").maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await logOrg(g.m.org.id, g.user.id, "booking.delete", null, { title: data.title });
  return NextResponse.json({ ok: true });
}
