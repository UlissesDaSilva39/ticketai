import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { safeMessage } from "@/lib/security/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { checkAudienceSchedule, checkExtras, checkPollAndLooking, checkWanted, mentionsIn, typeBadge } from "@/lib/posts/kinds";
import { isItemKind, storedKind } from "@/lib/posts/shop";
import { ownedItem } from "@/lib/posts/shop-server";

export const dynamic = "force-dynamic";

const MAX_BODY = 2000;

// Media must come from our own Supabase Storage (post-media bucket, or the
// legacy buckets used by older uploads), never arbitrary outside links.
function ownStorageUrl(value: unknown): string | null | false {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return false;
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`;
  const allowed = ["post-media/", "chat-attachments/", "TIketai%20Mp3%20Upload/", "TIketai Mp3 Upload/"];
  return allowed.some((b) => value.startsWith(base + b)) ? value : false;
}

export async function POST(req: NextRequest) {
  let payload: Record<string, unknown> = {};
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const { event_id, artist_slug } = payload as { event_id?: string; artist_slug?: string };
  const body = typeof payload.body === "string" ? payload.body.trim() : "";
  const audio_title = typeof payload.audio_title === "string" ? payload.audio_title.trim().slice(0, 120) || null : null;
  const audio_artist = typeof payload.audio_artist === "string" ? payload.audio_artist.trim().slice(0, 120) || null : null;
  const eventId = typeof event_id === "string" && /^[0-9a-f-]{36}$/i.test(event_id) ? event_id : null;
  if (event_id && !eventId) return NextResponse.json({ error: "Invalid event" }, { status: 400 });

  const image_url = ownStorageUrl(payload.image_url);
  const video_url = ownStorageUrl(payload.video_url);
  const audio_url = ownStorageUrl(payload.audio_url);
  if (image_url === false || video_url === false || audio_url === false) {
    return NextResponse.json({ error: "Media must be uploaded through GRID." }, { status: 400 });
  }
  if (body.length > MAX_BODY) {
    return NextResponse.json({ error: `Posts can be up to ${MAX_BODY} characters.` }, { status: 400 });
  }
  const extras = checkExtras(payload, body);
  if ("error" in extras) return NextResponse.json({ error: extras.error }, { status: 400 });
  const partB = checkPollAndLooking(payload, extras.cols.post_type);
  if ("error" in partB) return NextResponse.json({ error: partB.error }, { status: 400 });
  const partC = checkAudienceSchedule(payload);
  if ("error" in partC) return NextResponse.json({ error: partC.error }, { status: 400 });
  const isC = partC.cols.audience !== "everyone" || !!partC.cols.publish_at;
  const isD = extras.cols.post_type === "sell";
  const isW = extras.cols.post_type === "wanted";
  const wanted = isW ? checkWanted(payload) : null;
  if (wanted && "error" in wanted) return NextResponse.json({ error: wanted.error }, { status: 400 });
  if (isW && !body) return NextResponse.json({ error: "Describe what you're looking for." }, { status: 400 });
  if ((extras.cols.post_type === "poll" || extras.cols.post_type === "looking_for") && !body) {
    return NextResponse.json({ error: extras.cols.post_type === "poll" ? "Write your question." : "Describe what you're looking for." }, { status: 400 });
  }
  if (!body && !eventId && !image_url && !video_url && !audio_url && !extras.cols.link_url && !isD) {
    return NextResponse.json({ error: "Post needs text, a photo, a video, audio, or an event" }, { status: 400 });
  }

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // Anti-spam: 10 posts per 10 minutes per user.
  if (!rateLimit(`post-create:${user.id}`, 10, 10 * 60 * 1000).ok) {
    return NextResponse.json({ error: "You're posting too fast. Try again in a few minutes." }, { status: 429 });
  }

  if (eventId) {
    const { data: ev } = await supabase.from("events").select("id").eq("id", eventId).eq("status", "published").maybeSingle();
    if (!ev) return NextResponse.json({ error: "That event isn't available to share." }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const authorType =
    profile?.role === "promoter" ? "promoter"
    : profile?.role === "venue" ? "venue"
    : profile?.role === "admin" ? "promoter"
    : "user";

  let insertArtistSlug: string | null = null;
  let insertAuthorType = authorType;
  if (artist_slug && typeof artist_slug === "string") {
    const { data: owned } = await supabase
      .from("artists")
      .select("slug")
      .eq("slug", artist_slug)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (owned) {
      insertArtistSlug = artist_slug;
      insertAuthorType = "artist";
    }
  }

  // Sell posts: the item must be the member's own and on sale right now.
  let itemCols: { item_kind: string; item_id: string } | null = null;
  let soldItem: Awaited<ReturnType<typeof ownedItem>> = null;
  if (isD) {
    const k = payload.item_kind, id = payload.item_id;
    if (!isItemKind(k) || typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Pick what you're selling." }, { status: 400 });
    const item = await ownedItem(user.id, storedKind(k), id);
    if (!item) return NextResponse.json({ error: "That item isn't yours or isn't on sale right now." }, { status: 400 });
    itemCols = { item_kind: item.kind, item_id: item.id };
    soldItem = item;
  }

  // Backstage-only posts need Backstage switched on (at least one active tier).
  if (partC.cols.audience === "backstage") {
    const { data: tiers } = await createAdminClient().from("backstage_tiers").select("id").eq("artist_id", user.id).eq("active", true).limit(1);
    if (!tiers?.length) return NextResponse.json({ error: "Set up Backstage first, so fans can join. Then you can post just for them.", setup: "/backstage" }, { status: 400 });
  }

  // @mentions: only real GRID members who haven't blocked (or been blocked by) the author.
  const usernames = mentionsIn(body);
  let mentioned: { id: string }[] = [];
  if (usernames.length) {
    const admin = createAdminClient();
    const [{ data: found }, hidden] = await Promise.all([
      admin.from("profiles").select("id, username").in("username", usernames).limit(10),
      hiddenUserIds(user.id),
    ]);
    mentioned = (found ?? []).filter((p) => p.id !== user.id && !hidden.includes(p.id));
    // Followers-only / Backstage posts: only tag people who'll be able to see the post.
    if (mentioned.length && partC.cols.audience !== "everyone") {
      const ids = mentioned.map((m) => m.id);
      const { data: allowed } = partC.cols.audience === "followers"
        ? await admin.from("follows").select("follower_id").eq("target_id", user.id).eq("target_type", "user").in("follower_id", ids)
        : await admin.from("backstage_members").select("fan_id").eq("artist_id", user.id).in("status", ["active", "trialing", "past_due"]).in("fan_id", ids);
      const ok = new Set((allowed ?? []).map((r) => ((r as { follower_id?: string; fan_id?: string }).follower_id ?? (r as { fan_id?: string }).fan_id) as string));
      mentioned = mentioned.filter((m) => ok.has(m.id));
    }
  }

  const baseRow = {
      author_id: user.id,
      author_type: insertAuthorType,
      artist_slug: insertArtistSlug,
      body: body || null,
      event_id: eventId,
      image_url,
      video_url,
      audio_url,
      audio_title: audio_url ? audio_title : null,
      audio_artist: audio_url ? audio_artist : null,
  };
  const COLS = "id, author_id, author_type, artist_slug, body, event_id, image_url, video_url, audio_url, audio_title, audio_artist, like_count, comment_count, share_count, created_at";
  const isB = extras.cols.post_type === "poll" || extras.cols.post_type === "looking_for";
  const EXTRA_COLS = ", post_type, link_url, cta_kind, cta_url, credits, tags, release_date" + (isB ? ", poll_options, poll_closes_at, looking_roles, looking_where, looking_when, looking_budget" : "") + (isC ? ", audience, publish_at" : "") + (isD ? ", item_kind, item_id" : "") + (isW ? ", wanted_kind, wanted_licence, wanted_budget_pence, wanted_by" : "");
  let { data, error } = await supabase
    .from("posts")
    .insert({
      ...baseRow, ...extras.cols, ...partB.cols,
      ...(isC ? partC.cols : {}),
      ...(itemCols ?? {}),
      ...(wanted && "cols" in wanted ? wanted.cols : {}),
      // A scheduled post takes its place in the feed at the time it goes live.
      ...(partC.cols.publish_at ? { created_at: partC.cols.publish_at } : {}),
      mentions: mentioned.length ? mentioned.map((m) => m.id) : null,
    })
    .select(COLS + EXTRA_COLS)
    .single();
  // Before the post-types SQL is run, save the post without the new details.
  if (error && /post_type|link_url|cta_|credits|tags|release_date|mentions|poll_|looking_|audience|publish_at|item_|wanted_|posts_type_check|schema cache/i.test(error.message)) {
    if (extras.cols.post_type !== "update" || extras.cols.link_url || isC) {
      return NextResponse.json({ error: "New post types are being switched on. Please post it as an Update for now." }, { status: 503 });
    }
    ({ data, error } = await supabase.from("posts").insert(baseRow).select(COLS).single());
  }

  if (!error && data && mentioned.length) {
    const { data: me } = await supabase.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle();
    const who = (me?.full_name && !me.full_name.includes("@") ? me.full_name : me?.username) || "Someone";
    const kind = typeBadge(extras.cols.post_type);
    const when = partC.cols.publish_at ? ` (goes live ${new Date(partC.cols.publish_at).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})` : "";
    await Promise.all(mentioned.map((m) => notifyServer({ userId: m.id, type: "mention", title: `${who} tagged you${kind ? ` in a ${kind.toLowerCase()} post` : ""}${when}`, body: body.slice(0, 140), href: `/post/${(data as unknown as { id: string }).id}` }).catch(() => undefined)));
  }

  if (error) return NextResponse.json({ error: safeMessage(error, undefined, '/api/posts/create') }, { status: 500 });

  // Sell posts come back with their product card, so the feed shows it straight away.
  return NextResponse.json({ post: soldItem ? { ...(data as unknown as Record<string, unknown>), item: soldItem } : data });
}
