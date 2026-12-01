import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTier } from "@/lib/pro";
import { GROUP_LIMITS } from "@/lib/groups/catalog";
import { currentUser } from "@/lib/groups/server";

export const dynamic = "force-dynamic";

// GET /api/groups/limits → how many groups this member may run on their plan.
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ signedIn: false });
  const tier = await getTier(user.id).catch(() => "free" as const);
  const limit = GROUP_LIMITS[tier] ?? GROUP_LIMITS.free;
  const { count, error } = await createAdminClient().from("grid_groups").select("id", { count: "exact", head: true }).eq("owner_id", user.id);
  if (error) return NextResponse.json({ signedIn: true, setupPending: true, tier, limit, used: 0, canCreate: false });
  const used = count ?? 0;
  return NextResponse.json({ signedIn: true, tier, limit, used, canCreate: used < limit });
}
