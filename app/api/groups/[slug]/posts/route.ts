import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { canModerate, canRead, isPostKind } from "@/lib/groups/catalog";
import { cleanLink, cleanText, currentUser, fail, loadGroup, notReady, recount, viewerFor } from "@/lib/groups/server";
import { listPosts } from "@/lib/groups/posts";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ slug: string }> };

// GET /api/groups/<slug>/posts?before=<iso>&kind=  (signed-in readers)
export async function GET(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) return fail("Join GRID to read group posts.", 401);
  const group = await loadGroup(slug);
  if (!group) return fail("Group not found.", 404);
  const viewer = await viewerFor(group, user.id);
  if (!canRead(group, viewer) || viewer.status === "banned") return fail("Join this group to read its posts.", 403);
  const before = req.nextUrl.searchParams.get("before");
  const kind = req.nextUrl.searchParams.get("kind");
  const res = await listPosts(group.id, {
    viewerId: user.id,
    mod: canModerate(viewer),
    limit: 20,
    before: before && !Number.isNaN(Date.parse(before)) ? new Date(before).toISOString() : undefined,
    kind: isPostKind(kind) ? kind : undefined,
  });
  return NextResponse.json(res);
}

// POST /api/groups/<slug>/posts { kind, body, link }  (active members)
export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) return fail("Please log in to post.", 401);
  const group = await loadGroup(slug);
  if (!group) return fail("Group not found.", 404);
  const viewer = await viewerFor(group, user.id);
  if (viewer.status !== "active") return fail("Join the group to post.", 403);
  if (!(await rateLimitShared(`group-post:${user.id}`, 10, 60 * 60 * 1000)).ok) return fail("You're posting a lot. Take a break and try again later.", 429);

  const b = await req.json().catch(() => ({}));
  const body = cleanText(b.body, 3000);
  if (body.length < 2) return fail("Write something first.");
  const kind = isPostKind(b.kind) ? b.kind : "discussion";
  const link = b.link ? cleanLink(b.link) : null;
  if (b.link && !link) return fail("That link doesn't look right. Use a full address starting with https://");

  const admin = createAdminClient();
  const { data, error } = await admin.from("grid_group_posts").insert({ group_id: group.id, author_id: user.id, kind, body, link_url: link }).select("id").single();
  if (error || !data) return notReady("post", error);
  await admin.from("grid_groups").update({ last_post_at: new Date().toISOString() }).eq("id", group.id);
  await recount(group.id);
  return NextResponse.json({ id: data.id });
}
