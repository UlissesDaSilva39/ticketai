import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { notifyServer } from "@/lib/notify-server";
import { canModerate, canRead } from "@/lib/groups/catalog";
import { UUID, cleanText, currentUser, fail, loadGroup, notReady, peopleById, recount, viewerFor } from "@/lib/groups/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ slug: string; postId: string }> };

async function load(slug: string, postId: string) {
  if (!UUID.test(postId)) return null;
  const group = await loadGroup(slug);
  if (!group) return null;
  const { data: post } = await createAdminClient().from("grid_group_posts").select("id, group_id, author_id, body, pinned").eq("id", postId).eq("group_id", group.id).maybeSingle();
  return post ? { group, post } : null;
}

// GET /api/groups/<slug>/posts/<postId>  → replies
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { slug, postId } = await params;
  const user = await currentUser();
  if (!user) return fail("Join GRID to read replies.", 401);
  const found = await load(slug, postId);
  if (!found) return fail("Post not found.", 404);
  const viewer = await viewerFor(found.group, user.id);
  if (!canRead(found.group, viewer) || viewer.status === "banned") return fail("Join this group to read replies.", 403);
  const mod = canModerate(viewer);
  const { data } = await createAdminClient().from("grid_group_replies").select("id, author_id, body, created_at").eq("post_id", postId).order("created_at", { ascending: true }).limit(200);
  const people = await peopleById((data ?? []).map((r) => r.author_id as string));
  return NextResponse.json({
    replies: (data ?? []).map((r) => ({ id: r.id, body: r.body, created_at: r.created_at, author: people.get(r.author_id as string) ?? null, canDelete: mod || r.author_id === user.id })),
  });
}

// POST /api/groups/<slug>/posts/<postId>
//   { action: "reply", body } | { action: "delete_reply", replyId } | { action: "delete" }
//   { action: "pin" | "unpin" }  (admins)  | { action: "report", reason }
export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug, postId } = await params;
  const user = await currentUser();
  if (!user) return fail("Please log in.", 401);
  const found = await load(slug, postId);
  if (!found) return fail("Post not found.", 404);
  const { group, post } = found;
  const viewer = await viewerFor(group, user.id);
  if (viewer.status === "banned") return fail("You can't do that.", 403);
  const mod = canModerate(viewer);
  const admin = createAdminClient();
  const b = await req.json().catch(() => ({}));
  const href = `/groups/${group.slug}#post-${post.id}`;

  switch (b.action) {
    case "reply": {
      if (viewer.status !== "active") return fail("Join the group to reply.", 403);
      if (!(await rateLimitShared(`group-reply:${user.id}`, 40, 60 * 60 * 1000)).ok) return fail("You're replying a lot. Try again later.", 429);
      const body = cleanText(b.body, 1500);
      if (!body) return fail("Write a reply first.");
      const { data, error } = await admin.from("grid_group_replies").insert({ post_id: post.id, group_id: group.id, author_id: user.id, body }).select("id").single();
      if (error || !data) return notReady("reply", error);
      await syncReplies(post.id);
      if (post.author_id !== user.id) await notifyServer({ userId: post.author_id, type: "group", title: `New reply in ${group.name}`, body: body.slice(0, 120), href });
      return NextResponse.json({ id: data.id });
    }
    case "delete_reply": {
      if (!UUID.test(String(b.replyId ?? ""))) return fail("Choose a reply.");
      const { data: r } = await admin.from("grid_group_replies").select("author_id").eq("id", b.replyId).eq("post_id", post.id).maybeSingle();
      if (!r) return fail("Reply not found.", 404);
      if (!mod && r.author_id !== user.id) return fail("You can only delete your own replies.", 403);
      await admin.from("grid_group_replies").delete().eq("id", b.replyId);
      await syncReplies(post.id);
      return NextResponse.json({ ok: true });
    }
    case "delete": {
      if (!mod && post.author_id !== user.id) return fail("You can only delete your own posts.", 403);
      await admin.from("grid_group_posts").delete().eq("id", post.id);
      await recount(group.id);
      return NextResponse.json({ ok: true });
    }
    case "pin":
    case "unpin": {
      if (!mod) return fail("Only the group's admins can pin posts.", 403);
      await admin.from("grid_group_posts").update({ pinned: b.action === "pin" }).eq("id", post.id);
      return NextResponse.json({ ok: true });
    }
    case "report": {
      if (!canRead(group, viewer)) return fail("You can't report this.", 403);
      if (!(await rateLimitShared(`group-report:${user.id}`, 10, 24 * 60 * 60 * 1000)).ok) return fail("You've sent a lot of reports today. We'll review them soon.", 429);
      const reason = cleanText(b.reason, 500) || "No reason given";
      const { error } = await admin.from("contact_messages").insert({
        name: "Group report",
        email: user.email ?? "unknown@grid.invalid",
        topic: "safety",
        message: `Reported post in group "${group.name}" (/groups/${group.slug}#post-${post.id}).\nReason: ${reason}\n\nPost: ${String(post.body).slice(0, 1000)}`,
        user_id: user.id,
      });
      if (error) return notReady("report", error);
      return NextResponse.json({ ok: true });
    }
    default:
      return fail("Unknown action.");
  }
}

async function syncReplies(postId: string) {
  const admin = createAdminClient();
  const { count } = await admin.from("grid_group_replies").select("id", { count: "exact", head: true }).eq("post_id", postId);
  await admin.from("grid_group_posts").update({ reply_count: count ?? 0 }).eq("id", postId);
}
