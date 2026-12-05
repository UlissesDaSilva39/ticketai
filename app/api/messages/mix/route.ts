import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds, notInList } from "@/lib/privacy/blocks";
import { visibleTo } from "@/lib/posts/kinds";
import { displayName } from "@/lib/display";

export const dynamic = "force-dynamic";

type Post = { id: string; author_id: string; audio_url: string | null; audio_title: string | null; audio_artist: string | null; image_url: string | null; like_count: number | null; created_at: string; audience?: string | null; publish_at?: string | null };
const COLS = "id, author_id, audio_url, audio_title, audio_artist, image_url, like_count, created_at";
const WEEK = 7 * 864e5;

/**
 * GET /api/messages/mix?tab=following|trending
 * "Your GRID Mix": tracks posted on GRID. Following = newest tracks from people you follow;
 * Trending = most-hyped tracks of the last 30 days, boosted tracks first.
 * Same visibility rules as the feed (followers-only / Backstage / scheduled / blocked).
 */
export async function GET(req: Request) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const tab = new URL(req.url).searchParams.get("tab") === "trending" ? "trending" : "following";

  const admin = createAdminClient();
  const [hidden, followsRes, backstageRes] = await Promise.all([
    hiddenUserIds(user.id),
    admin.from("follows").select("target_id").eq("follower_id", user.id).eq("target_type", "user").limit(2000),
    admin.from("backstage_members").select("artist_id").eq("fan_id", user.id).in("status", ["active", "trialing", "past_due"]).limit(500),
  ]);
  const follows = new Set((followsRes.data ?? []).map((r) => r.target_id as string));
  const backstage = new Set(((backstageRes.error ? [] : backstageRes.data) ?? []).map((r) => r.artist_id as string));
  const hiddenSet = new Set(hidden);

  const load = async (cols: string, boostedIds: string[] = []) => {
    let q = admin.from("posts").select(cols).not("audio_url", "is", null);
    if (boostedIds.length) q = q.in("id", boostedIds);
    else if (tab === "following") {
      if (!follows.size) return { data: [] as Post[], error: null };
      q = q.in("author_id", [...follows]).order("created_at", { ascending: false }).limit(60);
    } else {
      q = q.gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).order("like_count", { ascending: false }).order("created_at", { ascending: false }).limit(60);
    }
    if (hidden.length) q = q.not("author_id", "in", notInList(hidden));
    const r = await q;
    return { data: (r.data ?? []) as unknown as Post[], error: r.error };
  };
  // audience/publish_at arrive with a later migration; fall back if they don't exist yet.
  let cols = `${COLS}, audience, publish_at`;
  let res = await load(cols);
  if (res.error) { cols = COLS; res = await load(cols); }
  let posts = res.data;

  if (tab === "trending") {
    const { data: boosts } = await admin.from("post_boosts").select("post_id").gt("ends_at", new Date().toISOString()).limit(20);
    const ids = [...new Set((boosts ?? []).map((b) => b.post_id as string))];
    if (ids.length) {
      const boosted = (await load(cols, ids)).data;
      posts = [...boosted, ...posts.filter((p) => !ids.includes(p.id))];
    }
  }

  posts = posts.filter((p) => p.audio_url && !hiddenSet.has(p.author_id) && visibleTo(p, user.id, follows, backstage)).slice(0, 25);

  const authorIds = [...new Set(posts.map((p) => p.author_id))];
  const authors = new Map<string, { name: string; username: string | null; avatar: string | null }>();
  if (authorIds.length) {
    const { data } = await admin.from("profiles").select("id, full_name, username, avatar_url").in("id", authorIds);
    for (const a of data ?? []) authors.set(a.id as string, { name: displayName(a), username: (a.username as string) || null, avatar: (a.avatar_url as string) || null });
  }
  const liked = new Set<string>();
  if (posts.length) {
    const { data } = await supabase.from("post_likes").select("post_id").eq("user_id", user.id).in("post_id", posts.map((p) => p.id));
    for (const l of data ?? []) liked.add(l.post_id as string);
  }

  const now = Date.now();
  const tracks = posts.map((p) => {
    const a = authors.get(p.author_id);
    return {
      id: p.id,
      title: (p.audio_title || "").trim() || "Untitled track",
      artist: (p.audio_artist || "").trim() || a?.name || "GRID artist",
      authorId: p.author_id,
      authorName: a?.name ?? "GRID artist",
      username: a?.username ?? null,
      cover: p.image_url || a?.avatar || null,
      audio: p.audio_url,
      likes: p.like_count ?? 0,
      liked: liked.has(p.id),
      isNew: now - Date.parse(p.created_at) < WEEK,
      mine: p.author_id === user.id,
    };
  });
  return NextResponse.json({ tab, tracks, followsAnyone: follows.size > 0 }, { headers: { "cache-control": "no-store" } });
}
