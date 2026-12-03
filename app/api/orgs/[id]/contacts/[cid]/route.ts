import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkContact, UUID } from "@/lib/orgs/crm";
import { isActiveMember, orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// PATCH /api/orgs/<id>/contacts/<cid> : edit a contact (members and up).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; cid: string }> }) {
  const { id, cid } = await params;
  const g = await orgGate(id, "edit");
  if ("res" in g) return g.res;
  if (!UUID.test(cid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const c = checkContact(await req.json().catch(() => ({})));
  if ("error" in c) return NextResponse.json({ error: c.error }, { status: 400 });
  if (!(await isActiveMember(g.m.org.id, c.row.owner_id))) return NextResponse.json({ error: "Pick someone in the team." }, { status: 400 });
  const { data, error } = await createAdminClient().from("org_contacts").update({ ...c.row, updated_at: new Date().toISOString() }).eq("id", cid).eq("org_id", g.m.org.id).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

// DELETE /api/orgs/<id>/contacts/<cid> : remove a contact (admins and owners; its tasks stay, unlinked).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; cid: string }> }) {
  const { id, cid } = await params;
  const g = await orgGate(id, "manage_team");
  if ("res" in g) return g.res;
  if (!UUID.test(cid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { data } = await createAdminClient().from("org_contacts").delete().eq("id", cid).eq("org_id", g.m.org.id).select("name").maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await logOrg(g.m.org.id, g.user.id, "contact.delete", null, { name: data.name });
  return NextResponse.json({ ok: true });
}
