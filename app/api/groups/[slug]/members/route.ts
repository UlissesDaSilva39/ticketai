import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canModerate, canRead } from "@/lib/groups/catalog";
import { currentUser, fail, loadGroup, peopleById, viewerFor } from "@/lib/groups/server";

export const dynamic = "force-dynamic";

// GET /api/groups/<slug>/members  → members (and, for admins, join requests)
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) return fail("Please log in to see members.", 401);
  const group = await loadGroup(slug);
  if (!group) return fail("Group not found.", 404);
  const viewer = await viewerFor(group, user.id);
  if (!canRead(group, viewer)) return fail("Join this group to see its members.", 403);
  const mod = canModerate(viewer);

  const statuses = mod ? ["active", "pending", "banned"] : ["active"];
  const { data } = await createAdminClient().from("grid_group_members").select("user_id, role, status, created_at").eq("group_id", group.id).in("status", statuses).order("created_at", { ascending: true }).limit(500);
  const rows = data ?? [];
  const people = await peopleById(rows.map((r) => r.user_id as string));
  const order = { owner: 0, admin: 1, member: 2 } as Record<string, number>;
  const list = rows
    .map((r) => ({ ...(people.get(r.user_id as string) ?? { id: r.user_id, name: "GRID member", username: null, avatar: null, city: null }), role: r.role, status: r.status, joined: r.created_at }))
    .sort((a, b) => order[a.role] - order[b.role]);
  return NextResponse.json({ members: list.filter((m) => m.status === "active"), pending: list.filter((m) => m.status === "pending"), banned: list.filter((m) => m.status === "banned") });
}
