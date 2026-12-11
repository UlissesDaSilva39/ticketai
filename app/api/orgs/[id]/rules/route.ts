import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { orgGate, isActiveMember } from "@/lib/orgs/gate";
import { UUID, logOrg } from "@/lib/orgs/server";
import { parsePounds } from "@/lib/orgs/spend";

export const dynamic = "force-dynamic";

const pounds = (v: unknown): number | null | undefined => {
  if (v === null || v === "" ) return null;
  if (v === undefined) return undefined;
  if (v === 0 || v === "0") return 0;
  const p = parsePounds(v);
  return p === null ? undefined : p;
};

// PATCH /api/orgs/<id>/rules
//   { monthly_budget, default_limit, ads_need_approval }  : the team's spending rules
//   { user_id, limit }                                     : one member's limit ("" / null = no limit)
// Admins and owners only.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await orgGate((await params).id, "manage_team");
  if ("res" in g) return g.res;
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const now = new Date().toISOString();
  if (typeof b.user_id === "string") {
    if (!UUID.test(b.user_id) || !(await isActiveMember(g.m.org.id, b.user_id))) return NextResponse.json({ error: "That person isn't on the team." }, { status: 400 });
    const limit = pounds(b.limit);
    if (limit === undefined) return NextResponse.json({ error: "Enter a limit in pounds, 0 to always ask, or leave it empty for no limit." }, { status: 400 });
    const { error } = await admin.from("org_member_limits").upsert({ org_id: g.m.org.id, user_id: b.user_id, limit_pence: limit, updated_by: g.user.id, updated_at: now }, { onConflict: "org_id,user_id" });
    if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
    await logOrg(g.m.org.id, g.user.id, "limit.set", b.user_id, { limit_pence: limit });
    return NextResponse.json({ ok: true, limit_pence: limit });
  }
  const budget = pounds(b.monthly_budget);
  const def = pounds(b.default_limit);
  if (budget === undefined || def === undefined || def === null) return NextResponse.json({ error: "Enter amounts in pounds (leave the budget empty for no budget)." }, { status: 400 });
  const patch = { org_id: g.m.org.id, monthly_budget_pence: budget, default_limit_pence: def, ads_need_approval: b.ads_need_approval !== false, updated_by: g.user.id, updated_at: now };
  const { error } = await admin.from("org_settings").upsert(patch, { onConflict: "org_id" });
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  await logOrg(g.m.org.id, g.user.id, "settings.update", null, { monthly_budget_pence: budget, default_limit_pence: def, ads_need_approval: patch.ads_need_approval });
  return NextResponse.json({ ok: true });
}
