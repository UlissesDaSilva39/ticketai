import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { currentUser, logOrg, orgFor, UUID } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// POST /api/orgs/<id>/transfer { userId } : an owner hands ownership to an active member and becomes an admin.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const m = await orgFor((await params).id, user.id);
  if (!m) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!can(m.role, "transfer")) return NextResponse.json({ error: "Only an owner can do this." }, { status: 403 });
  const { userId } = await req.json().catch(() => ({}));
  if (!UUID.test(userId ?? "") || userId === user.id) return NextResponse.json({ error: "Pick someone in the team." }, { status: 400 });
  const admin = createAdminClient();
  const { data: t } = await admin.from("org_members").select("status").eq("org_id", m.org.id).eq("user_id", userId).maybeSingle();
  if (t?.status !== "active") return NextResponse.json({ error: "They need to have joined the team first." }, { status: 409 });
  await admin.from("org_members").update({ role: "owner" }).eq("org_id", m.org.id).eq("user_id", userId);
  const { error } = await admin.from("org_members").update({ role: "admin" }).eq("org_id", m.org.id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "Couldn't finish the handover." }, { status: 500 });
  await logOrg(m.org.id, user.id, "owner.transfer", userId);
  return NextResponse.json({ ok: true });
}
