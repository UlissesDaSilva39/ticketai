import { NextResponse } from "next/server";
import { sessionCards } from "@/lib/live/session-cards";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds, notInList } from "@/lib/privacy/blocks";
import { isPublicNow, pollResults, visibleTo } from "@/lib/posts/kinds";
import { mergeReposts, type RepostedBy } from "@/lib/posts/reposts";
import { followedReposts, repostStats } from "@/lib/posts/reposts-server";
import { loadItems, shopCounts } from "@/lib/posts/shop-server";
import { promotedIds } from "@/lib/promote/server";

export async function GET(req: Request) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();

  const url = new URL(req.url);
  const offset = parseInt(url.searchParams.get("offset") || "0", 10);
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "20", 10), 50);

  const BASE_COLUMNS =
    "id, body, author_id, author_type, image_url, video_url, audio_url, audio_title, audio_artist, event_id, like_count, comment_count, share_count, created_at";
  // "Following" tab: only people you follow, plus your own posts.
  const followingOnly = url.searchParams.get("tab") === "following" && !!user;
  // "Shop" tab: only posts with something to buy.
  const shopOnly = url.searchParams.get("tab") === "shop";
  let authorFilter: string[] | null = null;
  if (followingOnly) {
    const { data: f } = await supabase.from("follows").select("target_id").eq("follower_id", user!.id).eq("target_type", "user").limit(2000);
    authorFilter = [user!.id, ...(f ?? []).map((r) => r.target_id as string)];
  }
  // People you blocked, or who blocked you, don't appear in your feed.
  const hidden = await hiddenUserIds(user?.id);
  // Who sees what: followers-only and Backstage-only posts, and scheduled posts
  // (the database enforces the same rule; this keeps the feed's pages full and correct).
  const admin0 = createAdminClient();
  const [{ data: myFollows }, { data: myBackstage }] = user
    ? await Promise.all([
        supabase.from("follows").select("target_id").eq("follower_id", user.id).eq("target_type", "user").limit(2000),
        admin0.from("backstage_members").select("artist_id").eq("fan_id", user.id).in("status", ["active", "trialing", "past_due"]).limit(500),
      ])
    : [{ data: [] }, { data: [] }];
  const followIds = new Set((myFollows ?? []).map((r) => r.target_id as string));
  const backstageIds = new Set((myBackstage ?? []).map((r) => r.artist_id as string));
  const nowIso = new Date().toISOString();
  const ids = (xs: Set<string>) => notInList([...xs]);
  const audienceOr = ["audience.eq.everyone", user ? `author_id.eq.${user.id}` : null, followIds.size ? `and(audience.eq.followers,author_id.in.${ids(followIds)})` : null, backstageIds.size ? `and(audience.eq.backstage,author_id.in.${ids(backstageIds)})` : null].filter(Boolean).join(",");
  const publishOr = [`publish_at.is.null`, `publish_at.lte."${nowIso}"`, user ? `author_id.eq.${user.id}` : null].filter(Boolean).join(",");
  let useAudience = true;
  const query = (cols: string) => {
    let q = supabase.from("posts").select(cols).order("created_at", { ascending: false }).range(offset, offset + limit - 1);
    if (authorFilter) q = q.in("author_id", authorFilter);
    if (hidden.length) q = q.not("author_id", "in", notInList(hidden));
    if (useAudience) q = q.or(audienceOr).or(publishOr);
    if (shopOnly) q = q.eq("post_type", "sell");
    return q;
  };
  // Newer columns arrive with later migrations (edited_at: 20261208; post types: 20261228).
  // Until they're run, load what exists so the feed always works.
  const EXTRA_COLUMNS = "post_type, link_url, cta_kind, cta_url, credits, tags, release_date";
  const EXTRA_B = "poll_options, poll_closes_at, looking_roles, looking_where, looking_when, looking_budget";
  let POST_COLUMNS = `${BASE_COLUMNS}, edited_at, ${EXTRA_COLUMNS}, ${EXTRA_B}, audience, publish_at, item_kind, item_id`;
  let first = await query(POST_COLUMNS);
  if (first.error && /item_kind|item_id/.test(first.error.message)) {
    POST_COLUMNS = `${BASE_COLUMNS}, edited_at, ${EXTRA_COLUMNS}, ${EXTRA_B}, audience, publish_at`;
    first = await query(POST_COLUMNS);
  }
  if (shopOnly && first.error) return NextResponse.json({ posts: [], authors: {}, liked: {}, following: {}, saved: {}, viewerId: user?.id ?? null });
  if (first.error && /audience|publish_at/.test(first.error.message)) {
    useAudience = false;
    POST_COLUMNS = `${BASE_COLUMNS}, edited_at, ${EXTRA_COLUMNS}, ${EXTRA_B}`;
    first = await query(POST_COLUMNS);
  }
  if (first.error && /poll_|looking_/.test(first.error.message)) {
    POST_COLUMNS = `${BASE_COLUMNS}, edited_at, ${EXTRA_COLUMNS}`;
    first = await query(POST_COLUMNS);
  }
  if (first.error && /post_type|link_url|cta_|credits|tags|release_date/.test(first.error.message)) {
    POST_COLUMNS = `${BASE_COLUMNS}, edited_at`;
    first = await query(POST_COLUMNS);
  }
  if (first.error && /edited_at/.test(first.error.message)) {
    POST_COLUMNS = BASE_COLUMNS;
    first = await query(POST_COLUMNS);
  }
  const posts = first.data as unknown as { id: string; body: string | null; author_id: string; author_type: string | null; image_url: string | null; video_url: string | null; audio_url: string | null; audio_title: string | null; audio_artist: string | null; event_id: string | null; like_count: number | null; comment_count: number | null; share_count: number | null; created_at: string; edited_at?: string | null; post_type?: string | null; link_url?: string | null; cta_kind?: string | null; cta_url?: string | null; credits?: string | null; tags?: string[] | null; release_date?: string | null; poll_options?: string[] | null; poll_closes_at?: string | null; looking_roles?: string[] | null; looking_where?: string | null; looking_when?: string | null; looking_budget?: string | null; audience?: string | null; publish_at?: string | null; item_kind?: string | null; item_id?: string | null }[] | null;

  // Promoted posts are pinned at the top of the first page: paid boosts (from the Boost page)
  // and the monthly Premium post boost. Each shows a "Promoted" label.
  type Row = NonNullable<typeof posts>[number] & { boosted?: boolean; reposted_by?: RepostedBy | null };
  let list: Row[] = posts || [];
  let promotedProfile: Record<string, unknown> | null = null;
  if (offset === 0 && !followingOnly && !shopOnly) {
    const [{ data: boosts }, paidPostIds, profileIds] = await Promise.all([
      supabase.from("post_boosts").select("post_id, ends_at").gt("ends_at", new Date().toISOString()).order("starts_at", { ascending: false }).limit(3),
      promotedIds("post").catch(() => [] as string[]),
      promotedIds("profile").catch(() => [] as string[]),
    ]);
    const boostedIds = [...new Set([...paidPostIds, ...(boosts ?? []).map((b) => b.post_id as string)])].slice(0, 5);
    // One promoted profile (a boosted profile / press kit) is shown as a card in the feed.
    const candidates = profileIds.filter((id) => id !== user?.id && !hidden.includes(id) && !followIds.has(id));
    if (candidates.length) {
      const pickId = candidates[Math.floor(Math.random() * candidates.length)];
      const admin1 = createAdminClient();
      const [{ data: pp }, { count }] = await Promise.all([
        admin1.from("profiles").select("id, full_name, username, avatar_url, cover_image, role, genre, city, headline, is_public").eq("id", pickId).maybeSingle(),
        admin1.from("follows").select("id", { count: "exact", head: true }).eq("target_type", "user").eq("target_id", pickId),
      ]);
      if (pp && pp.is_public !== false && pp.username) {
        const realName = pp.full_name && !String(pp.full_name).includes("@") ? pp.full_name : null;
        promotedProfile = { id: pp.id, name: realName || pp.username, username: pp.username, avatar: pp.avatar_url ?? null, cover: pp.cover_image ?? null, line: [pp.headline || pp.role, pp.genre, pp.city].filter(Boolean).join(" · "), followers: count ?? 0 };
      }
    }
    if (boostedIds.length) {
      const { data: boostedPosts } = await supabase.from("posts").select(POST_COLUMNS).in("id", boostedIds);
      const pinned = ((boostedPosts ?? []) as unknown as Row[]).filter((p) => !hidden.includes(p.author_id) && visibleTo(p, user?.id ?? null, followIds, backstageIds)).map((p) => ({ ...p, boosted: true }));
      list = [...pinned, ...list.filter((p) => !boostedIds.includes(p.id))];
    }
  }
  // Reposts: public posts that people you follow (or you) reposted in the last week, on the first page.
  if (offset === 0 && !shopOnly && user) {
    const rs = await followedReposts(user.id, [...followIds], hidden, 8).catch(() => []);
    if (rs.length) {
      const missing = rs.map((r) => r.postId).filter((id) => !list.some((p) => p.id === id));
      const { data: extra } = missing.length ? await supabase.from("posts").select(POST_COLUMNS).in("id", missing) : { data: [] };
      const byId = new Map([...list, ...((extra ?? []) as unknown as Row[])].map((p) => [p.id, p]));
      const items = rs.flatMap((r) => {
        const p = byId.get(r.postId);
        return p && !hidden.includes(p.author_id) && isPublicNow(p) ? [{ post: p, by: r.by }] : [];
      });
      list = mergeReposts(list, items, 5);
    }
  }
  const authorIds = [...new Set(list.map((p) => p.author_id))];
  const { data: profiles } = authorIds.length
    ? await supabase.from("profiles").select("id, full_name, username, avatar_url, role, genre").in("id", authorIds)
    : { data: [] };

  const authors: Record<string, { name: string; username: string | null; avatar: string | null; role: string | null; genre: string | null; pro?: boolean; tier?: "pro" | "premium" }> = {};
  for (const p of profiles || []) {
    // Some older accounts saved their email as the name; never show emails publicly.
    const realName = p.full_name && !p.full_name.includes("@") ? p.full_name : null;
    authors[p.id] = {
      name: realName || p.username || "GRID member",
      username: p.username,
      avatar: p.avatar_url,
      role: p.role,
      genre: p.genre,
    };
  }

  const liked: Record<string, boolean> = {};
  if (user && list.length) {
    const { data: userLikes } = await supabase
      .from("post_likes")
      .select("post_id")
      .eq("user_id", user.id)
      .in("post_id", list.map((p) => p.id));
    for (const l of userLikes || []) liked[l.post_id] = true;
  }

  // Pro badge: which authors have an active subscription or free Pro grant.
  if (authorIds.length) {
    const admin = createAdminClient();
    const nowIso = new Date().toISOString();
    const [{ data: subs }, { data: grants }] = await Promise.all([
      admin.from("subscriptions").select("user_id, plan").in("user_id", authorIds).in("status", ["trialing", "active", "past_due"]),
      admin.from("pro_grants").select("user_id").in("user_id", authorIds).gt("expires_at", nowIso),
    ]);
    for (const row of grants ?? []) {
      if (authors[row.user_id]) Object.assign(authors[row.user_id], { pro: true, tier: authors[row.user_id].tier ?? "pro" });
    }
    for (const row of subs ?? []) {
      if (authors[row.user_id]) Object.assign(authors[row.user_id], { pro: true, tier: row.plan === "premium" ? "premium" : "pro" });
    }
  }

  // Attach shared events (title, date, venue, image) for event cards.
  const eventIds = [...new Set(list.map((p) => p.event_id).filter(Boolean))] as string[];
  const { data: events } = eventIds.length
    ? await supabase.from("events").select("id, title, start_date, venue_name, venue_city, hero_image").in("id", eventIds)
    : { data: [] };
  const eventsById = Object.fromEntries((events ?? []).map((e) => [e.id, e]));
  const postsWithEvents = list.map((p) => ({ ...p, event: p.event_id ? eventsById[p.event_id] ?? null : null }));

  // Which of these authors the viewer already follows (for the Follow button).
  const following: Record<string, boolean> = {};
  if (user && authorIds.length) {
    const { data: f } = await supabase
      .from("follows")
      .select("target_id")
      .eq("follower_id", user.id)
      .eq("target_type", "user")
      .in("target_id", authorIds);
    for (const row of f || []) following[row.target_id] = true;
  }

  // Which of these posts the viewer has saved (table arrives with the 20261208 migration).
  const saved: Record<string, boolean> = {};
  if (user && list.length) {
    const { data: s } = await supabase.from("saved_posts").select("post_id").eq("user_id", user.id).in("post_id", list.map((p) => p.id));
    for (const row of s || []) saved[row.post_id] = true;
  }

  // GRID Sessions: posts that announce a session carry its card (Remind me / Join).
  const sessions = await sessionCards(list.map((p) => p.id), user?.id ?? null);
  for (const p of postsWithEvents) if (sessions.has(p.id)) (p as Record<string, unknown>).session = sessions.get(p.id);

  // Product cards for Sell posts (only public listing fields).
  const itemRefs = list.filter((p) => p.item_kind && p.item_id).map((p) => ({ kind: p.item_kind!, id: p.item_id! }));
  const items = itemRefs.length ? await loadItems(itemRefs) : new Map();

  // Poll results (and the viewer's own vote) for polls on this page.
  const pollIds = list.filter((p) => Array.isArray(p.poll_options) && p.poll_options.length).map((p) => p.id);
  const polls: Record<string, { counts: number[]; total: number; pct: number[]; mine: number | null }> = {};
  if (pollIds.length) {
    const { data: votes } = await createAdminClient().from("post_poll_votes").select("post_id, user_id, option_idx").in("post_id", pollIds).limit(50000);
    for (const p of list) {
      if (!pollIds.includes(p.id)) continue;
      const vs = (votes ?? []).filter((v) => v.post_id === p.id);
      polls[p.id] = { ...pollResults(p.poll_options!, vs.map((v) => v.option_idx as number)), mine: user ? ((vs.find((v) => v.user_id === user.id)?.option_idx as number | undefined) ?? null) : null };
    }
  }

  // Repost counts, and which posts the viewer has reposted (empty until the reposts table exists).
  // Plus how many things each author sells, for the "Shop · 5" button.
  const [reposts, shops] = await Promise.all([
    repostStats(list.map((p) => p.id), user?.id ?? null).catch(() => ({ counts: {} as Record<string, number>, mine: {} as Record<string, boolean> })),
    shopCounts(authorIds.filter((id) => id !== user?.id)).catch(() => ({} as Record<string, number>)),
  ]);

  return NextResponse.json({ posts: postsWithEvents.map((p) => {
    const item = p.item_kind && p.item_id ? items.get(`${p.item_kind}:${p.item_id}`) ?? null : undefined;
    return { ...p, repost_count: reposts.counts[p.id] ?? 0, ...(polls[p.id] ? { poll: polls[p.id] } : {}), ...(item !== undefined ? { item } : {}) };
  }), authors, liked, following, saved, reposted: reposts.mine, shops, viewerId: user?.id ?? null, promotedProfile });
}
