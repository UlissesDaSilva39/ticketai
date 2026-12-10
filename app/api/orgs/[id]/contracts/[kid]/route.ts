import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/orgs/calendar";
import { orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// DELETE /api/orgs/<id>/contracts/<kid> : admins and owners can delete a contract that was never sent or signed.
// Anything sent or signed stays on record (cancel it instead).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; kid: string }> }) {
  const { id, kid } = await params;
  const g = await orgGate(id, "manage_team");
  if ("res" in g) return g.res;
  if (!UUID.test(kid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const admin = createAdminClient();
  const { data: k } = await admin.from("org_contracts").select("title, status, sent_version, signed_version").eq("id", kid).eq("org_id", g.m.org.id).maybeSingle();
  if (!k) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (k.status !== "draft" || k.sent_version || k.signed_version) return NextResponse.json({ error: "Only drafts that were never sent can be deleted. Cancel it instead." }, { status: 409 });
  const { error } = await admin.from("org_contracts").delete().eq("id", kid);
  if (error) return NextResponse.json({ error: "Couldn't delete." }, { status: 500 });
  await logOrg(g.m.org.id, g.user.id, "contract.delete", null, { title: k.title });
  return NextResponse.json({ ok: true });
}
