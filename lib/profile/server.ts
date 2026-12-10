// Server-only: everything the public profile page shows beyond the basic profile row.
import { createAdminClient } from "@/lib/supabase/admin";
import { displayName } from "@/lib/display";
import { getEntitlements } from "@/lib/entitlements/server";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { sellerBalance } from "@/lib/marketplace-seller";
import { LISTING_COLS } from "@/lib/posts/shop-server";
import { listingItem, type ShopItem } from "@/lib/posts/shop";
import { typeBadge } from "@/lib/posts/kinds";
import { loadEpk, type Epk } from "@/lib/epk/server";
import { cachedPublic } from "@/lib/cache/public-pages";
import { PUBLIC_PROFILE_COLUMNS } from "@/lib/db/public-columns";
import { sellerFeeRates } from "@/lib/pricing/seller-fees";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

export type ProfileCheck = { id: string; label: string; done: boolean; href: string };
export type ProfileExtras = {
  epk: Epk | null;
  following: number;
  posts: { id: string; body: string; badge: string | null; createdAt: string; likes: number; comments: number; audioTitle: string | null }[];
  shop: ShopItem[];
  tiers: { id: string; name: string; pricePence: number; perks: string | null }[];
  similar: { id: string; name: string; username: string; avatar: string | null; line: string }[];
  owner: null | { checks: ProfileCheck[]; strength: number; views30: number; newFollowers30: number; earned30: number; canSeeViewers: boolean; viewers: { id: string; name: string; username: string | null }[] };
};

/** A name that is safe to show publicly: never an email address. */
export const publicName = (p: { full_name?: string | null; username?: string | null }) =>
  (p.full_name && !p.full_name.includes("@") ? p.full_name.trim() : null) || p.username || "GRID member";

export async function profileExtras(p: Row, viewerId: string | null, opts: { keepSimilar?: boolean } = {}): Promise<ProfileExtras> {
  const admin = createAdminClient();
  const id = p.id as string;
  const isOwner = viewerId === id;
  const nowIso = new Date().toISOString();
  const [epk, following, posts, listings, tiers, hidden] = await Promise.all([
    loadEpk(p.username as string, viewerId).catch(() => null),
    admin.from("follows").select("id", { count: "exact", head: true }).eq("follower_id", id).eq("target_type", "user"),
    quiet(admin.from("posts").select("id, body, post_type, created_at, like_count, comment_count, audio_title, audience, publish_at").eq("author_id", id).order("created_at", { ascending: false }).limit(12)),
    quiet(admin.from("marketplace_listings").select(LISTING_COLS).eq("seller_id", id).eq("status", "active").order("created_at", { ascending: false }).limit(6)),
    quiet(admin.from("backstage_tiers").select("id, name, price_pence, perks, active").eq("artist_id", id).eq("active", true).order("price_pence")),
    viewerId ? hiddenUserIds(viewerId) : Promise.resolve([] as string[]),
  ]);
  // Only what everyone can see: public, already published posts.
  const visible = posts.filter((x) => (x.audience ?? "everyone") === "everyone" && (!x.publish_at || String(x.publish_at) <= nowIso)).slice(0, 5);

  // People also viewed: public members in the same genre (or city), not already followed.
  const genre = (p.genre as string) ?? null, city = (p.city as string) ?? null;
  let similar: ProfileExtras["similar"] = [];
  if (genre || city) {
    let q = admin.from("profiles").select("id, full_name, username, avatar_url, role, genre, city").eq("is_public", true).neq("id", id).limit(12);
    q = genre ? q.eq("genre", genre) : q.eq("city", city as string);
    const rows = (await quiet(q)).filter((r) => r.username && r.id !== viewerId && !hidden.includes(r.id as string));
    const followed = viewerId && rows.length ? new Set((await quiet(admin.from("follows").select("target_id").eq("follower_id", viewerId).in("target_id", rows.map((r) => r.id as string)))).map((f) => f.target_id as string)) : new Set<string>();
    similar = rows.filter((r) => !followed.has(r.id as string)).slice(0, opts.keepSimilar ? 12 : 3).map((r) => ({ id: r.id as string, name: publicName(r as { full_name: string; username: string }), username: r.username as string, avatar: (r.avatar_url as string) ?? null, line: [r.genre, r.city].filter(Boolean).join(" · ") }));
  }

  const shopRate = (await sellerFeeRates([id])).get(id); // shop prices include GRID's fee
  const extras: ProfileExtras = {
    epk, following: following.count ?? 0,
    posts: visible.map((x) => ({ id: x.id as string, body: String(x.body ?? "").slice(0, 280), badge: typeBadge(x.post_type as string), createdAt: x.created_at as string, likes: Number(x.like_count) || 0, comments: Number(x.comment_count) || 0, audioTitle: (x.audio_title as string) ?? null })),
    shop: listings.map((l) => listingItem(l, shopRate)).filter((i) => i.available),
    tiers: tiers.map((t) => ({ id: t.id as string, name: t.name as string, pricePence: Number(t.price_pence) || 0, perks: (t.perks as string) ?? null })),
    similar, owner: null,
  };

  if (isOwner) {
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [views, newF, bal, ent] = await Promise.all([
      quiet(admin.from("profile_views").select("viewer_id, viewed_at").eq("viewed_id", id).gte("viewed_at", since).order("viewed_at", { ascending: false }).limit(500)),
      admin.from("follows").select("id", { count: "exact", head: true }).eq("target_type", "user").eq("target_id", id).gte("created_at", since),
      sellerBalance(admin, id).catch(() => null),
      getEntitlements(id).catch(() => null),
    ]);
    const earned30 = bal ? bal.orders.filter((o) => o.paid_at && o.paid_at >= since).reduce((s, o) => s + (Number(o.amount_pence) || 0), 0) : 0;
    const canSeeViewers = !!ent?.features.see_profile_viewers;
    let viewers: { id: string; name: string; username: string | null }[] = [];
    if (canSeeViewers && views.length) {
      const ids = [...new Set(views.map((v) => v.viewer_id as string))].slice(0, 6);
      const rows = await quiet(admin.from("profiles").select("id, full_name, username").in("id", ids));
      viewers = ids.map((vid) => rows.find((r) => r.id === vid)).filter(Boolean).map((r) => ({ id: r!.id as string, name: displayName(r!), username: (r!.username as string) ?? null }));
    }
    const realName = !!p.full_name && !String(p.full_name).includes("@");
    const checks: ProfileCheck[] = [
      { id: "photo", label: "Profile photo", done: !!p.avatar_url, href: "/profile/edit" },
      { id: "name", label: "Your name (not your email)", done: realName, href: "/profile/edit" },
      { id: "cover", label: "Cover image", done: !!p.cover_image, href: "/profile/edit" },
      { id: "bio", label: "Headline or bio", done: !!p.bio || !!p.headline, href: "/profile/edit" },
      { id: "open", label: "What you're open to", done: Array.isArray(p.open_to) && (p.open_to as unknown[]).length > 0, href: "/profile/edit" },
      { id: "links", label: "Music or social links", done: !!(p.spotify || p.soundcloud || p.youtube || p.instagram || p.website), href: "/profile/edit" },
      { id: "track", label: "A track people can play", done: (epk?.tracks.length ?? 0) > 0, href: "/home" },
      { id: "service", label: "A service people can book", done: (epk?.services.length ?? 0) > 0, href: "/services/new" },
    ];
    extras.owner = { checks, strength: Math.round((checks.filter((c) => c.done).length / checks.length) * 100), views30: views.length, newFollowers30: newF.count ?? 0, earned30, canSeeViewers, viewers };
  }
  return extras;
}

/**
 * What every visitor sees on /u/<username>: the profile row and its extras, shared between visitors
 * for up to a minute. Null for a missing or private profile (owners get theirs fresh instead).
 * "People also viewed" keeps up to 12 here; similarFor() trims it per viewer.
 */
export async function publicProfile(username: string) {
  return cachedPublic("profile", username, async () => {
    const { data: p } = await createAdminClient().from("profiles").select(PUBLIC_PROFILE_COLUMNS).ilike("username", username).maybeSingle();
    if (!p || !p.is_public) return null;
    const x = await profileExtras({ ...p }, null, { keepSimilar: true });
    return { profile: p, x };
  });
}

/** "People also viewed" for one viewer: without people they've blocked (or who blocked them), themselves, or people they already follow. */
export async function similarFor(similar: ProfileExtras["similar"], viewerId: string | null): Promise<ProfileExtras["similar"]> {
  if (!viewerId || !similar.length) return similar.slice(0, 3);
  const ids = similar.map((s) => s.id);
  const [hidden, follows] = await Promise.all([
    hiddenUserIds(viewerId),
    quiet(createAdminClient().from("follows").select("target_id").eq("follower_id", viewerId).in("target_id", ids)),
  ]);
  const skip = new Set([viewerId, ...hidden, ...follows.map((f) => f.target_id as string)]);
  return similar.filter((s) => !skip.has(s.id)).slice(0, 3);
}
