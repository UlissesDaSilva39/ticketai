import { NextRequest, NextResponse } from "next/server";
import { audit } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";

export const dynamic = "force-dynamic";

// PATCH /api/admin/surveys/<id> { active?, reward_days? }  (admins only)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const b = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (typeof b.active === "boolean") patch.active = b.active;
  if ([0, 7, 14, 30].includes(b.reward_days)) patch.reward_days = b.reward_days;
  if (!Object.keys(patch).length) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  const { error } = await createAdminClient().from("surveys").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  await audit(gate.user.id, "survey.update", { type: "survey", id }, { active: b.active ?? null });
  return NextResponse.json({ ok: true });
}
