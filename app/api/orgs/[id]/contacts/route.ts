import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkContact } from "@/lib/orgs/crm";
import { isActiveMember, orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";
const MAX_CONTACTS = 5000;

// POST /api/orgs/<id>/contacts : add a contact (members and up).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await orgGate((await params).id, "edit");
  if ("res" in g) return g.res;
  const c = checkContact(await req.json().catch(() => ({})));
  if ("error" in c) return NextResponse.json({ error: c.error }, { status: 400 });
  if (!(await isActiveMember(g.m.org.id, c.row.owner_id))) return NextResponse.json({ error: "Pick someone in the team." }, { status: 400 });
  const admin = createAdminClient();
  const { count } = await admin.from("org_contacts").select("id", { count: "exact", head: true }).eq("org_id", g.m.org.id);
  if ((count ?? 0) >= MAX_CONTACTS) return NextResponse.json({ error: "This organisation has reached 5,000 contacts." }, { status: 400 });
  const { data, error } = await admin.from("org_contacts").insert({ ...c.row, org_id: g.m.org.id, owner_id: c.row.owner_id ?? g.user.id, created_by: g.user.id }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Contacts aren't switched on yet." }, { status: 503 });
  await logOrg(g.m.org.id, g.user.id, "contact.create", null, { name: c.row.name });
  return NextResponse.json({ id: data.id });
}
