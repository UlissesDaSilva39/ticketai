// Server-only: builds a member's taste and the candidate items for JUKE.
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { genresIn, JUKE_GENRES, rank, type Candidate, type Taste } from "./core";
import { sellerFeeRates } from "@/lib/pricing/seller-fees";
import { SELLER_FEE_RATE, withSellerFee } from "@/lib/fees";

export type JukeCard = Candidate & {
  title: string; subtitle: string | null; image: string | null; href: string; badge: string | null;
};

/** An event's own words decide its genre; the organiser's genre is only a fallback. */
const eventGenres = (e: Record<string, unknown>, orgGenre: string | null | undefined) => {
  const own = genresIn(e.title as string, e.description as string, e.event_type as string);
  return own.length ? own : genresIn(orgGenre);
};
const name = (p: { full_name?: string | null; username?: string | null }) => (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username) ?? "GRID member";
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export async function loadTaste(userId: string) {
  const admin = createAdminClient();
  const quiet = async <T,>(q: PromiseLike<{ data: T | null; error: unknown }>, fallback: T) => { const r = await q; return r.error ? fallback : r.data ?? fallback; };
  const [profile, prefs, follows, feedback, blocked] = await Promise.all([
    quiet(admin.from("profiles").select("genre, city, headline, bio").eq("id", userId).maybeSingle(), null as { genre: string | null; city: string | null; headline: string | null; bio: string | null } | null),
    quiet(admin.from("juke_prefs").select("genres, moods").eq("user_id", userId).maybeSingle(), null as { genres: string[]; moods: string[] } | null),
    quiet(admin.from("follows").select("target_id").eq("follower_id", userId).limit(5000), [] as { target_id: string }[]),
    quiet(admin.from("juke_feedback").select("item_type, item_id, action, genres, source_id").eq("user_id", userId).limit(5000), [] as { item_type: string; item_id: string; action: string; genres: string[]; source_id: string | null }[]),
    hiddenUserIds(userId),
  ]);
  const saved = (prefs?.genres ?? []).filter((g) => JUKE_GENRES.some((x) => x.id === g));
  const fromProfile = genresIn(profile?.genre, profile?.headline);
  const more = feedback.filter((f) => f.action === "more_like_this");
  const not = feedback.filter((f) => f.action === "not_for_me");
  const dislikedGenres = new Map<string, number>();
  for (const f of not) for (const g of f.genres ?? []) dislikedGenres.set(g, (dislikedGenres.get(g) ?? 0) + 1);
  const taste: Taste = {
    genres: [...new Set([...saved, ...fromProfile, ...more.flatMap((f) => f.genres ?? [])])],
    city: profile?.city?.trim() || null,
    following: new Set(follows.map((f) => f.target_id)),
    dislikedGenres,
    dislikedSources: new Set(not.map((f) => f.source_id).filter(Boolean) as string[]),
    likedSources: new Set(more.map((f) => f.source_id).filter(Boolean) as string[]),
  };
  const hidden = new Set(feedback.filter((f) => f.action !== "more_like_this").map((f) => `${f.item_type}:${f.item_id}`));
  return { taste, savedGenres: saved, savedMoods: prefs?.moods ?? [], profileGenres: fromProfile, hidden, blocked: new Set(blocked), feedbackCount: feedback.length };
}

export async function loadCandidates(userId: string, taste: Taste, blocked: Set<string>, hidden: Set<string>) {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const rows = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
  const [events, people, listings] = await Promise.all([
    rows<Record<string, unknown>>(admin.from("events").select("*").eq("status", "published").gte("start_date", nowIso).order("start_date").limit(300)),
    rows<Record<string, unknown>>(admin.from("profiles").select("id, full_name, username, avatar_url, genre, city, role, headline, open_to, is_public, created_at").neq("id", userId).limit(400)),
    rows<Record<string, unknown>>(admin.from("marketplace_listings").select("id, kind, title, description, price_pence, cover_url, seller_id, created_at, sales_count").eq("status", "active").neq("seller_id", userId).limit(300)),
  ]);
  const evIds = events.filter((e) => !e.is_test).map((e) => e.id as string);
  const pIds = people.map((p) => p.id as string);
  const orgIds = [...new Set(events.map((e) => e.organizer_id as string).filter(Boolean))];
  const following = [...taste.following];
  const [interest, theirFollowers, orgs] = await Promise.all([
    evIds.length ? rows<{ event_id: string; user_id: string }>(admin.from("event_interest").select("event_id, user_id").in("event_id", evIds).limit(20000)) : Promise.resolve([]),
    pIds.length ? rows<{ follower_id: string; target_id: string }>(admin.from("follows").select("follower_id, target_id").in("target_id", pIds).limit(20000)) : Promise.resolve([]),
    orgIds.length ? rows<{ id: string; genre: string | null; full_name: string | null; username: string | null }>(admin.from("profiles").select("id, genre, full_name, username").in("id", orgIds)) : Promise.resolve([]),
  ]);
  const orgById = new Map(orgs.map((o) => [o.id, o]));
  const fset = new Set(following);
  const cards: JukeCard[] = [];

  for (const e of events) {
    if (e.is_test || blocked.has(e.organizer_id as string) || e.organizer_id === userId || hidden.has(`event:${e.id}`)) continue;
    const ints = interest.filter((i) => i.event_id === e.id);
    if (ints.some((i) => i.user_id === userId)) continue; // already going / interested
    const org = orgById.get(e.organizer_id as string);
    const prices = ((e.ticket_types as { price?: number }[] | null) ?? []).map((t) => Number(t.price)).filter((n) => Number.isFinite(n));
    cards.push({
      type: "event", id: e.id as string, genres: eventGenres(e, org?.genre), city: (e.venue_city as string) ?? null,
      sourceId: (e.organizer_id as string) ?? null, friendsInvolved: ints.filter((i) => fset.has(i.user_id)).length, popularity: ints.length,
      createdAt: (e.created_at as string) ?? null, startsAt: e.start_date as string,
      title: e.title as string, subtitle: [new Date(e.start_date as string).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), e.venue_name, e.venue_city].filter(Boolean).join(" · "),
      image: (e.hero_image as string) ?? null, href: `/event/${e.id}`, badge: prices.length ? (Math.min(...prices) === 0 ? "Free" : `From ${gbp(Math.min(...prices) * 100)}`) : null,
    });
  }

  for (const p of people) {
    const id = p.id as string;
    if (p.is_public === false || blocked.has(id) || fset.has(id) || hidden.has(`person:${id}`)) continue;
    const fol = theirFollowers.filter((f) => f.target_id === id);
    const openTo = Array.isArray(p.open_to) && (p.open_to as string[]).some((x) => x === "collabs" || x === "bookings");
    cards.push({
      type: "person", id, genres: genresIn(p.genre as string, p.headline as string), city: (p.city as string) ?? null, sourceId: id,
      friendsInvolved: fol.filter((f) => fset.has(f.follower_id)).length, popularity: fol.length, createdAt: (p.created_at as string) ?? null, openTo,
      title: name(p as { full_name: string | null; username: string | null }), subtitle: (p.headline as string) || [p.genre, p.city].filter(Boolean).join(" · ") || null,
      image: (p.avatar_url as string) ?? null, href: p.username ? `/u/${p.username}` : "#", badge: openTo ? "Open to collabs" : null,
    });
  }

  // Prices shown with GRID's fee included (gear has no buyer fee).
  const listingRates = await sellerFeeRates(listings.filter((l) => l.kind !== "gear").map((l) => l.seller_id as string));
  for (const l of listings) {
    if (blocked.has(l.seller_id as string) || hidden.has(`listing:${l.id}`)) continue;
    cards.push({
      type: "listing", id: l.id as string, genres: genresIn(l.title as string, l.description as string), city: null, sourceId: (l.seller_id as string) ?? null,
      friendsInvolved: 0, popularity: Number(l.sales_count) || 0, createdAt: (l.created_at as string) ?? null,
      title: l.title as string, subtitle: String(l.kind).replace(/_/g, " "), image: (l.cover_url as string) ?? null,
      href: l.kind === "gear" ? `/marketplace/gear/${l.id}` : "/marketplace?tab=digital", badge: gbp(l.kind === "gear" ? Number(l.price_pence) || 0 : withSellerFee(Number(l.price_pence) || 0, listingRates.get(l.seller_id as string) ?? SELLER_FEE_RATE)),
    });
  }
  return cards;
}

export async function recommendations(userId: string, opts: { type?: string | null; mood?: string[]; genre?: string | null; limit?: number }) {
  const t = await loadTaste(userId);
  const all = await loadCandidates(userId, t.taste, t.blocked, t.hidden);
  const pool = opts.type ? all.filter((c) => c.type === opts.type) : all;
  return { ...t, items: rank(pool, t.taste, { limit: opts.limit ?? 30, mood: opts.mood, genre: opts.genre }) };
}
