// Server-only: reposts. Uses the server key; the post_reposts table has RLS on and no policies.
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { isPublicNow } from "@/lib/posts/kinds";
import { REPOST_WINDOW_DAYS, type RepostedBy } from "./reposts";

type DbError = { code?: string; message?: string; details?: string | null; hint?: string | null };
export type RepostResult = { ok: true; reposted: boolean; count: number } | { ok: false; status: number; error: string; db?: DbError };

const displayName = (p: { full_name?: string | null; username?: string | null } | null | undefined) =>
  (p?.full_name && !p.full_name.includes("@") ? p.full_name : p?.username) || "A GRID member";

async function countFor(postId: string) {
  const { count } = await createAdminClient().from("post_reposts").select("id", { count: "exact", head: true }).eq("post_id", postId);
  return count ?? 0;
}

/** Repost a public post (optionally with a comment). Reposting again updates the comment. The author is told once. */
export async function repost(userId: string, postId: string, comment: string | null): Promise<RepostResult> {
  const admin = createAdminClient();
  const { data: post } = await admin.from("posts").select("*").eq("id", postId).maybeSingle();
  if (!post) return { ok: false, status: 404, error: "This post no longer exists." };
  if (post.author_id === userId) return { ok: false, status: 400, error: "You can't repost your own post. Boost it instead to reach more people." };
  if (!isPublicNow(post)) return { ok: false, status: 400, error: "Only posts for Everyone can be reposted." };

  const { data: before, error: readErr } = await admin.from("post_reposts").select("id").eq("post_id", postId).eq("user_id", userId).maybeSingle();
  if (readErr) return { ok: false, status: 500, error: "Couldn't repost. Please try again.", db: readErr };
  const { error } = await admin.from("post_reposts").upsert({ post_id: postId, user_id: userId, comment }, { onConflict: "post_id,user_id" });
  if (error) return { ok: false, status: 500, error: "Couldn't repost. Please try again.", db: error };

  if (!before) {
    const { data: me } = await admin.from("profiles").select("full_name, username").eq("id", userId).maybeSingle();
    const snippet = String(post.audio_title || post.body || "").replace(/\s+/g, " ").trim().slice(0, 80);
    await notifyServer({
      userId: post.author_id as string,
      type: "posts",
      title: `${displayName(me)} reposted your post`,
      body: comment ? `“${comment.slice(0, 120)}”` : snippet || "Your post is reaching more people.",
      href: `/post/${postId}`,
    }).catch(() => undefined);
  }
  return { ok: true, reposted: true, count: await countFor(postId) };
}

/** Undo a repost. */
export async function undoRepost(userId: string, postId: string): Promise<RepostResult> {
  const { error } = await createAdminClient().from("post_reposts").delete().eq("post_id", postId).eq("user_id", userId);
  if (error) return { ok: false, status: 500, error: "Couldn't undo the repost. Please try again.", db: error };
  return { ok: true, reposted: false, count: await countFor(postId) };
}

/** Repost counts for these posts, and which of them the viewer reposted. Empty until the table exists. */
export async function repostStats(postIds: string[], viewerId: string | null) {
  const counts: Record<string, number> = {};
  const mine: Record<string, boolean> = {};
  if (!postIds.length) return { counts, mine };
  const { data, error } = await createAdminClient().from("post_reposts").select("post_id, user_id").in("post_id", postIds).limit(20000);
  if (error) return { counts, mine };
  for (const r of data ?? []) {
    counts[r.post_id as string] = (counts[r.post_id as string] ?? 0) + 1;
    if (viewerId && r.user_id === viewerId) mine[r.post_id as string] = true;
  }
  return { counts, mine };
}

/** Recent reposts by people the viewer follows (and the viewer's own), newest first. */
export async function followedReposts(viewerId: string, followIds: string[], hidden: string[], limit = 10) {
  const who = [viewerId, ...followIds.filter((id) => !hidden.includes(id))].slice(0, 1000);
  const since = new Date(Date.now() - REPOST_WINDOW_DAYS * 86_400_000).toISOString();
  const admin = createAdminClient();
  const { data, error } = await admin.from("post_reposts").select("post_id, user_id, comment, created_at").in("user_id", who).gte("created_at", since).order("created_at", { ascending: false }).limit(limit * 3);
  if (error || !data?.length) return [] as { postId: string; by: RepostedBy }[];
  const latest = new Map<string, (typeof data)[number]>();
  for (const r of data) if (!latest.has(r.post_id as string)) latest.set(r.post_id as string, r);
  const rows = [...latest.values()].slice(0, limit);
  const { data: people } = await admin.from("profiles").select("id, full_name, username").in("id", [...new Set(rows.map((r) => r.user_id as string))]);
  const byId = new Map((people ?? []).map((p) => [p.id as string, p]));
  return rows.map((r) => {
    const p = byId.get(r.user_id as string);
    return { postId: r.post_id as string, by: { id: r.user_id as string, name: displayName(p), username: (p?.username as string) ?? null, comment: (r.comment as string) ?? null, at: r.created_at as string } };
  });
}
