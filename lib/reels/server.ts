import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds, notInList } from "@/lib/privacy/blocks";
import { loadItems } from "@/lib/posts/shop-server";
import { promotedIds } from "@/lib/promote/server";
import type { ShopItem } from "@/lib/posts/shop";
import { orderReels, REELS_PAGE, VIEWER_KEY, type Reel, type ReelTab } from "./core";
export type { Reel } from "./core";

// GRID Reels: public posts that have a video, shown full screen one at a time.

type Row = {
  id: string; body: string | null; author_id: string; video_url: string; audio_title: string | null; audio_artist: string | null;
  like_count: number | null; comment_count: number | null; created_at: string; item_kind?: string | null; item_id?: string | null;
};

const BASE = "id, body, author_id, video_url, audio_title, audio_artist, like_count, comment_count, created_at";

/** One page of reels for a tab (or one creator's reels with `creator`). */
export async function loadReels(opts: { viewer: string | null; tab: ReelTab; offset?: number; creator?: string | null; start?: string | null }) {
  const admin = createAdminClient();
  const offset = Math.max(0, Math.min(opts.offset ?? 0, 2000));
  const viewer = opts.viewer;
  const nowIso = new Date().toISOString();
  const hidden = await hiddenUserIds(viewer);

  let authors: string[] | null = null;
  if (opts.tab === "following") {
    if (!viewer) return { reels: [] as Reel[], hasMore: false };
    const { data } = await admin.from("follows").select("target_id").eq("follower_id", viewer).eq("target_type", "user").limit(2000);
    authors = (data ?? []).map((r) => r.target_id as string);
    if (!authors.length) return { reels: [] as Reel[], hasMore: false };
  }

  // Newer columns (item_kind, audience, publish_at) arrive with later migrations; fall back if they're missing.
  const build = (cols: string, full: boolean): PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- column list is chosen at runtime
    let q: any = admin.from("posts").select(cols).not("video_url", "is", null).order("created_at", { ascending: false }).range(offset, offset + REELS_PAGE);
    if (full) {
      q = q.or(["audience.eq.everyone", "audience.is.null", viewer ? `author_id.eq.${viewer}` : null].filter(Boolean).join(","));
      q = q.or(["publish_at.is.null", `publish_at.lte."${nowIso}"`].join(","));
      if (opts.tab === "shop") q = q.not("item_id", "is", null);
    }
    if (authors) q = q.in("author_id", authors);
    if (opts.creator) q = q.eq("author_id", opts.creator);
    if (hidden.length) q = q.not("author_id", "in", notInList(hidden));
    return q;
  };
  let full = true;
  let res = await build(`${BASE}, item_kind, item_id, audience, publish_at`, true);
  if (res.error) {
    if (opts.tab === "shop") return { reels: [] as Reel[], hasMore: false };
    full = false;
    res = await build(BASE, false);
  }
  if (res.error) return { reels: [] as Reel[], hasMore: false };
  let rows = (res.data ?? []) as unknown as Row[];
  const hasMore = rows.length > REELS_PAGE;
  rows = rows.slice(0, REELS_PAGE);

  // A shared link (?r=id) opens on that reel first.
  const pinned: Row[] = [];
  if (offset === 0 && opts.start && /^[0-9a-f-]{36}$/i.test(opts.start)) {
    const { data } = await admin.from("posts").select(full ? `${BASE}, item_kind, item_id, audience, publish_at` : BASE).eq("id", opts.start).not("video_url", "is", null).maybeSingle();
    const p = data as unknown as (Row & { audience?: string | null; publish_at?: string | null }) | null;
    if (p && !hidden.includes(p.author_id) && (p.author_id === viewer || ((p.audience ?? "everyone") === "everyone" && (!p.publish_at || p.publish_at <= nowIso)))) pinned.push(p);
  }
  // For you: paid boosts on reels go first, with a "Promoted" label.
  let boosted: Row[] = [];
  if (offset === 0 && opts.tab === "foryou" && !opts.creator) {
    const ids = (await promotedIds("post").catch(() => [] as string[])).filter((id) => id !== opts.start);
    if (ids.length) {
      const { data } = await admin.from("posts").select(full ? `${BASE}, item_kind, item_id, audience, publish_at` : BASE).in("id", ids).not("video_url", "is", null);
      boosted = ((data ?? []) as unknown as (Row & { audience?: string | null; publish_at?: string | null })[])
        .filter((p) => !hidden.includes(p.author_id) && (p.audience ?? "everyone") === "everyone" && (!p.publish_at || p.publish_at <= nowIso));
    }
  }
  const ordered = orderReels(rows, boosted);
  const list = [...pinned.map((p) => ({ ...p, boosted: false })), ...ordered.filter((r) => !pinned.some((p) => p.id === r.id))];
  return { reels: await decorate(list, viewer), hasMore };
}

/** Names, likes, saves, follows, products and views for a list of reel rows. */
async function decorate(list: (Row & { boosted?: boolean })[], viewer: string | null): Promise<Reel[]> {
  if (!list.length) return [];
  const admin = createAdminClient();
  const ids = list.map((r) => r.id);
  const authorIds = [...new Set(list.map((r) => r.author_id))];
  const refs = list.filter((r) => r.item_kind && r.item_id).map((r) => ({ kind: r.item_kind!, id: r.item_id! }));
  const [{ data: profiles }, likes, saves, follows, items, views] = await Promise.all([
    admin.from("profiles").select("id, full_name, username, avatar_url").in("id", authorIds),
    viewer ? admin.from("post_likes").select("post_id").eq("user_id", viewer).in("post_id", ids) : Promise.resolve({ data: [] }),
    viewer ? admin.from("saved_posts").select("post_id").eq("user_id", viewer).in("post_id", ids) : Promise.resolve({ data: [] }),
    viewer ? admin.from("follows").select("target_id").eq("follower_id", viewer).eq("target_type", "user").in("target_id", authorIds) : Promise.resolve({ data: [] }),
    refs.length ? loadItems(refs) : Promise.resolve(new Map<string, ShopItem>()),
    viewCounts(ids),
  ]);
  const liked = new Set((likes.data ?? []).map((r) => (r as { post_id: string }).post_id));
  const saved = new Set((saves.data ?? []).map((r) => (r as { post_id: string }).post_id));
  const followed = new Set((follows.data ?? []).map((r) => (r as { target_id: string }).target_id));
  const people = new Map((profiles ?? []).map((p) => [p.id as string, p]));
  return list.map((r) => {
    const p = people.get(r.author_id);
    // Some older accounts saved their email as the name; never show emails publicly.
    const realName = p?.full_name && !String(p.full_name).includes("@") ? (p.full_name as string) : null;
    const item = r.item_kind && r.item_id ? items.get(`${r.item_kind}:${r.item_id}`) ?? null : null;
    return {
      id: r.id,
      videoUrl: r.video_url,
      caption: r.body,
      audio: r.audio_title ? [r.audio_title, r.audio_artist].filter(Boolean).join(" · ") : null,
      createdAt: r.created_at,
      likes: r.like_count ?? 0,
      comments: r.comment_count ?? 0,
      views: views.get(r.id) ?? 0,
      boosted: !!r.boosted,
      liked: liked.has(r.id),
      saved: saved.has(r.id),
      item: item && item.available ? item : null,
      author: { id: r.author_id, name: realName || (p?.username as string | null) || "GRID member", username: (p?.username as string | null) ?? null, avatar: (p?.avatar_url as string | null) ?? null, following: followed.has(r.author_id), isMe: viewer === r.author_id },
    };
  });
}

/** Views per reel (each person counted once a day). Zero until the reels migration is run. */
export async function viewCounts(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const admin = createAdminClient();
  const counts = await Promise.all(ids.map((id) => admin.from("reel_views").select("id", { count: "exact", head: true }).eq("post_id", id)));
  ids.forEach((id, i) => out.set(id, counts[i].error ? 0 : counts[i].count ?? 0));
  return out;
}

/** Counts a view (once per viewer per reel per day). Returns the new total, or null if it couldn't be saved. */
export async function recordView(postId: string, viewerKey: string): Promise<number | null> {
  if (!/^[0-9a-f-]{36}$/i.test(postId) || !VIEWER_KEY.test(viewerKey)) return null;
  const admin = createAdminClient();
  const { data: post } = await admin.from("posts").select("id").eq("id", postId).not("video_url", "is", null).maybeSingle();
  if (!post) return null;
  const { error } = await admin.from("reel_views").upsert({ post_id: postId, viewer_key: viewerKey, day: new Date().toISOString().slice(0, 10) }, { onConflict: "post_id,viewer_key,day", ignoreDuplicates: true });
  if (error) return null;
  return (await viewCounts([postId])).get(postId) ?? 0;
}

/** The creator's other reels for the side panel ("More from Maya"). */
export async function moreFromCreator(creator: string, viewer: string | null, except: string) {
  const { reels } = await loadReels({ viewer, tab: "foryou", creator });
  return reels.filter((r) => r.id !== except).slice(0, 6).map((r) => ({ id: r.id, videoUrl: r.videoUrl, views: r.views }));
}
