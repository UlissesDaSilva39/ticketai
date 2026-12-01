import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { canModerate, canRead, isGroupCategory } from "@/lib/groups/catalog";
import { cleanText, currentUser, fail, loadGroup, notReady, peopleById, recount, viewerFor } from "@/lib/groups/server";
import { listPosts } from "@/lib/groups/posts";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

// GET /api/groups/<slug>: the group, who's looking, and the latest posts they may read.
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  const group = await loadGroup(slug);
  if (!group) return fail("Group not found.", 404);
  const user = await currentUser();
  const viewer = await viewerFor(group, user?.id);
  if (viewer.status === "banned") return fail("You can't view this group.", 403);
  const admin = createAdminClient();

  const readable = canRead(group, viewer);
  const mod = canModerate(viewer);
  const [posts, { data: faces }, pending] = await Promise.all([
    readable ? listPosts(group.id, { viewerId: user?.id ?? null, mod, limit: viewer.signedIn ? 20 : 3 }) : Promise.resolve({ posts: [], more: false }),
    // Private groups keep their member list to members: outsiders don't see faces.
    readable ? admin.from("grid_group_members").select("user_id").eq("group_id", group.id).eq("status", "active").order("created_at", { ascending: true }).limit(8) : Promise.resolve({ data: [] as { user_id: string }[] }),
    mod ? admin.from("grid_group_members").select("user_id", { count: "exact", head: true }).eq("group_id", group.id).eq("status", "pending") : Promise.resolve({ count: 0 }),
  ]);
  const people = await peopleById((faces ?? []).map((f) => f.user_id as string));

  return NextResponse.json({
    group,
    viewer: { ...viewer, mod, readable, isOwner: !!user && group.owner_id === user.id },
    posts: posts.posts,
    more: viewer.signedIn ? posts.more : false,
    preview: !viewer.signedIn,
    faces: [...people.values()].slice(0, 8),
    pendingCount: pending.count ?? 0,
  });
}

// PATCH /api/groups/<slug> { description, rules, city, visibility, category }  (owner/admins)
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) return fail("Please log in.", 401);
  const group = await loadGroup(slug);
  if (!group) return fail("Group not found.", 404);
  if (!canModerate(await viewerFor(group, user.id))) return fail("Only the group's admins can edit it.", 403);
  if (!(await rateLimitShared(`group-edit:${user.id}`, 20, 60 * 60 * 1000)).ok) return fail("Too many changes. Try again later.", 429);

  const b = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (b.description !== undefined) {
    const d = cleanText(b.description, 500);
    if (d.length < 20) return fail("The description needs at least 20 characters.");
    patch.description = d;
  }
  if (b.rules !== undefined) patch.rules = cleanText(b.rules, 2000);
  if (b.city !== undefined) patch.city = cleanText(b.city, 60) || null;
  if (b.visibility === "public" || b.visibility === "private") patch.visibility = b.visibility;
  if (b.category !== undefined) {
    if (!isGroupCategory(b.category)) return fail("Choose who the group is for.");
    patch.category = b.category;
  }
  if (!Object.keys(patch).length) return fail("Nothing to change.");
  const admin = createAdminClient();
  const { error } = await admin.from("grid_groups").update(patch).eq("id", group.id);
  if (error) return notReady("edit", error);
  // A group that goes public lets everyone who was waiting straight in.
  if (patch.visibility === "public" && group.visibility === "private") {
    await admin.from("grid_group_members").update({ status: "active" }).eq("group_id", group.id).eq("status", "pending");
    await recount(group.id);
  }
  return NextResponse.json({ ok: true });
}

// DELETE /api/groups/<slug>  (owner only; removes posts and members too)
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) return fail("Please log in.", 401);
  const group = await loadGroup(slug);
  if (!group) return fail("Group not found.", 404);
  const viewer = await viewerFor(group, user.id);
  if (group.owner_id !== user.id && !viewer.siteAdmin) return fail("Only the owner can delete this group.", 403);
  const { error } = await createAdminClient().from("grid_groups").delete().eq("id", group.id);
  if (error) return notReady("delete", error);
  return NextResponse.json({ ok: true });
}
