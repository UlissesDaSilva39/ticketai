import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds, notInList } from "@/lib/privacy/blocks";

export const dynamic = "force-dynamic";

/**
 * GET /api/notifications/summary: what happened in the last 7 days, for the
 * "This week" strip on Notifications. Counts only (no names); each is null when
 * the table it comes from doesn't exist yet, and the page then leaves it out.
 */
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const admin = createAdminClient();
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const hidden = await hiddenUserIds(user.id);
  const notHidden = hidden.length ? notInList(hidden) : null;

  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const r = await q;
    return r.error ? null : r.count ?? 0;
  };

  let fq = admin.from("follows").select("id", { count: "exact", head: true }).eq("target_id", user.id).eq("target_type", "user").gte("created_at", since);
  if (notHidden) fq = fq.not("follower_id", "in", notHidden);
  let vq = admin.from("profile_views").select("id", { count: "exact", head: true }).eq("viewed_id", user.id).gte("viewed_at", since);
  if (notHidden) vq = vq.not("viewer_id", "in", notHidden);

  const { data: myPosts } = await admin.from("posts").select("id").eq("author_id", user.id).order("created_at", { ascending: false }).limit(200);
  const postIds = (myPosts ?? []).map((p) => p.id as string);
  let hypes: number | null = 0;
  if (postIds.length) {
    let hq = admin.from("post_likes").select("post_id", { count: "exact", head: true }).in("post_id", postIds).neq("user_id", user.id).gte("created_at", since);
    if (notHidden) hq = hq.not("user_id", "in", notHidden);
    hypes = await count(hq);
  }

  const [followers, views] = await Promise.all([count(fq), count(vq)]);
  return NextResponse.json({ followers, hypes, views }, { headers: { "cache-control": "private, max-age=60" } });
}
