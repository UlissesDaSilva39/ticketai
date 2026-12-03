import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser, logOrg, UUID } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// POST /api/orgs/<id>/invite { action: "accept" | "decline" } : answer your own invitation.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { action } = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const { data: inv } = await admin.from("org_members").select("status, role").eq("org_id", id).eq("user_id", user.id).maybeSingle();
  if (!inv || inv.status !== "invited") return NextResponse.json({ error: "No invitation found." }, { status: 404 });
  if (action === "accept") {
    await admin.from("org_members").update({ status: "active", joined_at: new Date().toISOString() }).eq("org_id", id).eq("user_id", user.id);
    await logOrg(id, user.id, "member.accept", null, { role: inv.role });
    const { data: org } = await admin.from("orgs").select("slug").eq("id", id).maybeSingle();
    return NextResponse.json({ ok: true, slug: org?.slug });
  }
  if (action === "decline") {
    await admin.from("org_members").delete().eq("org_id", id).eq("user_id", user.id);
    await logOrg(id, user.id, "member.decline");
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Accept or decline." }, { status: 400 });
}
