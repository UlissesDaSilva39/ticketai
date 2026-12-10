import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { UUID } from "@/lib/orgs/calendar";
import { orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// POST /api/orgs/<id>/contracts/<kid>/status { status: "sent" | "signed" | "cancelled" }
// Members can mark the current version as sent; admins and owners mark it signed or cancel.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; kid: string }> }) {
  const { id, kid } = await params;
  const g = await orgGate(id, "edit");
  if ("res" in g) return g.res;
  if (!UUID.test(kid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { status } = await req.json().catch(() => ({}));
  if (!["sent", "signed", "cancelled"].includes(status)) return NextResponse.json({ error: "Unknown status." }, { status: 400 });
  if (status !== "sent" && !can(g.m.role, "manage_team")) return NextResponse.json({ error: "Only admins and owners can mark a contract signed or cancelled." }, { status: 403 });
  const admin = createAdminClient();
  const { data: k } = await admin.from("org_contracts").select("title, status, current_version").eq("id", kid).eq("org_id", g.m.org.id).maybeSingle();
  if (!k) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (k.status === "signed" || k.status === "cancelled") return NextResponse.json({ error: "This contract is already " + k.status + "." }, { status: 409 });
  if (k.current_version < 1) return NextResponse.json({ error: "Write the contract first." }, { status: 409 });
  const now = new Date().toISOString();
  const patch = status === "sent" ? { status, sent_version: k.current_version } : status === "signed" ? { status, signed_version: k.current_version, signed_at: now } : { status };
  await admin.from("org_contracts").update({ ...patch, updated_at: now }).eq("id", kid);
  await logOrg(g.m.org.id, g.user.id, `contract.${status}`, null, { title: k.title, version: k.current_version });
  return NextResponse.json({ ok: true });
}
