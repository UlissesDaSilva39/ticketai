import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { notifyServer } from "@/lib/notify-server";
import { canModerate } from "@/lib/groups/catalog";
import { UUID, currentUser, fail, loadGroup, moderatorIds, notReady, recount, viewerFor } from "@/lib/groups/server";

export const dynamic = "force-dynamic";

// POST /api/groups/<slug>/membership
//   { action: "join" | "leave" }                                   (yourself)
//   { action: "approve" | "decline" | "remove" | "ban" | "unban", userId }   (owner/admins)
//   { action: "promote" | "demote", userId }                       (owner only)
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) return fail("Please log in to join groups.", 401);
  if (!(await rateLimitShared(`group-member:${user.id}`, 60, 60 * 60 * 1000)).ok) return fail("Too many attempts. Try again later.", 429);
  const group = await loadGroup(slug);
  if (!group) return fail("Group not found.", 404);
  const viewer = await viewerFor(group, user.id);
  const admin = createAdminClient();
  const b = await req.json().catch(() => ({}));
  const action = String(b.action ?? "");
  const href = `/groups/${group.slug}`;

  if (action === "join") {
    if (viewer.status === "banned") return fail("You can't join this group.", 403);
    if (viewer.status === "active" || viewer.status === "pending") return NextResponse.json({ status: viewer.status });
    const status = group.visibility === "private" ? "pending" : "active";
    const { error } = await admin.from("grid_group_members").insert({ group_id: group.id, user_id: user.id, role: "member", status });
    if (error) return notReady("join", error);
    if (status === "pending") {
      const mods = await moderatorIds(group.id);
      await Promise.all(mods.map((id) => notifyServer({ userId: id, type: "group", title: `New request to join ${group.name}`, body: "Approve or decline it in Manage.", href: `${href}?tab=manage` })));
    } else await recount(group.id);
    return NextResponse.json({ status });
  }

  if (action === "leave") {
    if (viewer.role === "owner") return fail("You own this group. Delete it from Manage instead, or ask GRID to transfer it.");
    if (viewer.status === "banned") return fail("You can't do that.", 403);
    await admin.from("grid_group_members").delete().eq("group_id", group.id).eq("user_id", user.id);
    await recount(group.id);
    return NextResponse.json({ status: "none" });
  }

  // Everything below acts on another member.
  const targetId = String(b.userId ?? "");
  if (!UUID.test(targetId) || targetId === user.id) return fail("Choose a member.");
  if (!canModerate(viewer)) return fail("Only the group's admins can do that.", 403);
  const { data: target } = await admin.from("grid_group_members").select("role, status").eq("group_id", group.id).eq("user_id", targetId).maybeSingle();
  if (!target && action !== "ban") return fail("That person isn't in this group.", 404);
  const isOwnerOrSite = viewer.role === "owner" || viewer.siteAdmin;
  if (target?.role === "owner") return fail("The owner can't be changed here.", 403);
  if (target?.role === "admin" && !isOwnerOrSite) return fail("Only the owner can change another admin.", 403);

  if (action === "approve") {
    if (target?.status !== "pending") return fail("There's no request to approve.", 409);
    await admin.from("grid_group_members").update({ status: "active" }).eq("group_id", group.id).eq("user_id", targetId);
    await notifyServer({ userId: targetId, type: "group", title: `You're in: ${group.name}`, body: "Your request to join was approved.", href });
  } else if (action === "decline" || action === "remove") {
    await admin.from("grid_group_members").delete().eq("group_id", group.id).eq("user_id", targetId);
  } else if (action === "unban") {
    if (target?.status !== "banned") return fail("That person isn't banned.", 409);
    // Lifting a ban removes the record, so they can ask to join again like anyone else.
    await admin.from("grid_group_members").delete().eq("group_id", group.id).eq("user_id", targetId).eq("status", "banned");
  } else if (action === "ban") {
    await admin.from("grid_group_members").upsert({ group_id: group.id, user_id: targetId, role: "member", status: "banned" }, { onConflict: "group_id,user_id" });
  } else if (action === "promote" || action === "demote") {
    if (!isOwnerOrSite) return fail("Only the owner can choose admins.", 403);
    if (target?.status !== "active") return fail("Only active members can be admins.", 409);
    await admin.from("grid_group_members").update({ role: action === "promote" ? "admin" : "member" }).eq("group_id", group.id).eq("user_id", targetId);
    if (action === "promote") await notifyServer({ userId: targetId, type: "group", title: `You're now an admin of ${group.name}`, href });
  } else return fail("Unknown action.");

  await recount(group.id);
  return NextResponse.json({ ok: true });
}
