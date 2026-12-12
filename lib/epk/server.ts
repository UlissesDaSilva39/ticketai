// Server-only: build an artist's EPK from their real GRID data.
import { createAdminClient } from "@/lib/supabase/admin";
import { displayName, roleLabel } from "@/lib/display";
import { getEntitlements } from "@/lib/entitlements/server";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { cachedPublic } from "@/lib/cache/public-pages";
import { BOOKER_ROLES, cleanVenues, epkChecks, nextDays, strength, type CalDay, type Check, type Highlight } from "./core";
import { ratingsFor } from "@/lib/reviews/server";
import { withBuyerFee } from "@/lib/services/catalog";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
const one = async (q: PromiseLike<{ data: Row | null; error: unknown }>) => { const r = await q; return r.error ? null : r.data; };

const LINKS: { key: string; label: string }[] = [
  { key: "spotify", label: "Spotify" }, { key: "soundcloud", label: "SoundCloud" }, { key: "youtube", label: "YouTube" },
  { key: "instagram", label: "Instagram" }, { key: "twitter", label: "X / Twitter" }, { key: "website", label: "Website" },
];
function toHref(key: string, value: string) {
  if (/^https:\/\//i.test(value)) return value;
  if (/^http:\/\//i.test(value)) return value.replace(/^http:/i, "https:");
  const handle = value.replace(/^@/, "").split("@")[0];
  if (key === "instagram") return `https://instagram.com/${encodeURIComponent(handle)}`;
  if (key === "twitter") return `https://x.com/${encodeURIComponent(handle)}`;
  return `https://${value.replace(/^\/+/, "")}`;
}
// Cheapest package as the buyer pays it (GRID's service fee included).
const pkgMin = (pkgs: unknown) => { const p = (Array.isArray(pkgs) ? pkgs : []).map((x: Row) => Number(x.price_pence)).filter((n) => n > 0).map(withBuyerFee); return p.length ? Math.min(...p) : null; };

export type Epk = {
  id: string; username: string; name: string; avatar: string | null; cover: string | null; headline: string; bio: string | null; pro: boolean;
  /** Shown as chips on the press kit and in the PDF. */
  city: string | null; genres: string[];
  /** Role and label only (city and genres show as chips next to it). */
  tagline: string;
  links: { key: string; label: string; href: string }[];
  stats: { followers: number; gigs: number; rating: number | null; reviews: number; licences: number; remixes: number };
  tracks: { id: string; title: string; audio: string | null; kind: "post" | "licence" | "remix"; href: string | null; note: string | null; action: string | null }[];
  services: { id: string; title: string; fromPence: number | null; rating: number | null; reviews: number }[];
  fromPence: number | null;
  upcoming: { id: string; kind: "event" | "session"; title: string; when: string; where: string | null; href: string }[];
  press: { highlights: Highlight[]; photos: string[]; riderUrl: string | null; venues: string[]; contact: string | null; travels: string | null; available: boolean };
  /** Latest public Spotify followers / YouTube views (from Insights snapshots). */
  reach: { spotify: number | null; youtube: number | null };
  /** Next 4 weeks: which days are already blocked or booked. */
  calendar: CalDay[];
  owner: null | { checks: Check[]; strength: number; views30: number; bookers30: number; requests30: number; canSeeViewers: boolean; viewers: { id: string; name: string; role: string }[] };
};

/**
 * The EPK for a username (null if there's no such public profile, or the viewer is blocked).
 * Visitors share a copy that's at most a minute old; the owner always gets a fresh one with their stats.
 */
export async function loadEpk(username: string, viewerId: string | null): Promise<Epk | null> {
  const [pub, hidden] = await Promise.all([
    cachedPublic("epk", username, () => buildEpk(username, null)),
    viewerId ? hiddenUserIds(viewerId) : Promise.resolve([] as string[]),
  ]);
  if (!pub) return viewerId ? buildEpk(username, viewerId) : null; // a private profile: only its owner gets it
  if (viewerId === pub.id) return buildEpk(username, viewerId);
  if (hidden.includes(pub.id)) return null;
  return pub;
}

async function buildEpk(username: string, viewerId: string | null): Promise<Epk | null> {
  const admin = createAdminClient();
  const p = await one(admin.from("profiles").select("id, full_name, username, avatar_url, cover_image, role, genre, label, city, bio, spotify, soundcloud, youtube, instagram, twitter, website, is_public").eq("username", username).maybeSingle());
  if (!p) return null;
  const id = p.id as string;
  const isOwner = viewerId === id;
  if (!isOwner && p.is_public === false) return null;
  const nowIso = new Date().toISOString();

  const today = nowIso.slice(0, 10);
  const until = new Date(Date.now() + 27 * 864e5).toISOString().slice(0, 10);
  const [followers, posts, licences, remixTracks, remixListings, services, gigs, events, sessions, press, ent, snaps, taken] = await Promise.all([
    admin.from("follows").select("id", { count: "exact", head: true }).eq("target_type", "user").eq("target_id", id),
    quiet(admin.from("posts").select("id, audio_url, audio_title, created_at").eq("author_id", id).not("audio_url", "is", null).order("created_at", { ascending: false }).limit(4)),
    quiet(admin.from("licence_listings").select("id, track_title, price_creator, price_commercial, price_sync, deals_count, status").eq("owner_id", id).eq("status", "active").limit(6)),
    quiet(admin.from("remix_tracks").select("id, title, stems_price_pence, status").eq("owner_id", id).eq("status", "open").limit(4)),
    quiet(admin.from("remix_listings").select("listing_id").eq("artist_id", id)),
    quiet(admin.from("service_listings").select("id, title, packages, rating_avg, rating_count, orders_completed, status").eq("seller_id", id).eq("status", "active").limit(6)),
    admin.from("service_orders").select("id", { count: "exact", head: true }).eq("seller_id", id).eq("status", "completed"),
    quiet(admin.from("events").select("id, title, start_date, venue_name, venue_city, status").eq("organizer_id", id).eq("status", "published").gte("start_date", nowIso).order("start_date").limit(4)),
    quiet(admin.from("live_streams").select("id, title, scheduled_for, status").eq("host_id", id).eq("status", "scheduled").gte("scheduled_for", nowIso).order("scheduled_for").limit(3)),
    // "*" so the page still works before the booking columns are added.
    one(admin.from("epk_press").select("*").eq("user_id", id).maybeSingle()),
    getEntitlements(id).catch(() => null),
    quiet(admin.from("platform_stats").select("platform, followers, views, captured_on").eq("user_id", id).order("captured_on", { ascending: false }).limit(10)),
    quiet(admin.from("service_availability").select("day, status").eq("seller_id", id).gte("day", today).lte("day", until).limit(60)),
  ]);

  const name = displayName(p);
  const links = LINKS.filter((l) => typeof p[l.key] === "string" && String(p[l.key]).trim()).map((l) => ({ ...l, href: toHref(l.key, String(p[l.key]).trim()) }));
  const svc = services.map((s) => ({ id: s.id as string, title: s.title as string, fromPence: pkgMin(s.packages), rating: Number(s.rating_count) > 0 ? Number(s.rating_avg) : null, reviews: Number(s.rating_count) || 0 }));
  // Overall seller rating from every verified review (gear, beats, merch, licences, stems, Compose Room and services).
  const all = (await ratingsFor([id]).catch(() => new Map())).get(id)?.seller;
  const reviews = all?.count || services.reduce((t, s) => t + (Number(s.rating_count) || 0), 0);
  const rating = all?.count ? all.avg : reviews ? services.reduce((t, s) => t + Number(s.rating_avg) * (Number(s.rating_count) || 0), 0) / reviews : null;
  const minLic = (l: Row) => { const v = [l.price_creator, l.price_commercial, l.price_sync].map(Number).filter((n) => n > 0); return v.length ? Math.min(...v) : null; };
  const gbp = (n: number) => `£${(n / 100).toFixed(n % 100 ? 2 : 0)}`;
  const tracks: Epk["tracks"] = [
    ...posts.map((t) => ({ id: t.id as string, title: (t.audio_title as string) || "Untitled track", audio: (t.audio_url as string) ?? null, kind: "post" as const, href: `/post/${t.id}`, note: null, action: null })),
    ...licences.map((l) => ({ id: l.id as string, title: l.track_title as string, audio: null, kind: "licence" as const, href: `/licensing/deal/${l.id}`, note: minLic(l) ? `License from ${gbp(minLic(l)!)}` : "Available to license", action: "License" })),
    ...remixTracks.map((r) => ({ id: r.id as string, title: r.title as string, audio: null, kind: "remix" as const, href: `/remix/track/${r.id}`, note: Number(r.stems_price_pence) ? `Stems ${gbp(Number(r.stems_price_pence))} · open for remixes` : "Free stems · open for remixes", action: "Remix" })),
  ];
  const upcoming: Epk["upcoming"] = [
    ...events.map((e) => ({ id: e.id as string, kind: "event" as const, title: e.title as string, when: e.start_date as string, where: [e.venue_name, e.venue_city].filter(Boolean).join(", ") || null, href: `/event/${e.id}` })),
    ...sessions.map((s) => ({ id: s.id as string, kind: "session" as const, title: s.title as string, when: s.scheduled_for as string, where: "GRID Session", href: `/live/${s.id}` })),
  ].sort((a, b) => a.when.localeCompare(b.when)).slice(0, 4);
  const highlights = (Array.isArray(press?.highlights) ? press!.highlights as Highlight[] : []).slice(0, 6);
  const photos = (Array.isArray(press?.photos) ? press!.photos as string[] : []).slice(0, 6);
  const epk: Epk = {
    id, username: p.username as string, name, avatar: (p.avatar_url as string) ?? null, cover: (p.cover_image as string) ?? null,
    headline: [roleLabel(p.role as string, p.genre as string), p.city, p.label].filter(Boolean).join(" · "), bio: (p.bio as string) ?? null,
    tagline: [roleLabel(p.role as string, null), p.label].filter(Boolean).join(" · "), city: (p.city as string) || null, genres: String(p.genre ?? "").split(/[,/|]/).map((g) => g.trim()).filter(Boolean).slice(0, 4),
    pro: !!ent && ent.tier !== "free", links,
    stats: { followers: followers.count ?? 0, gigs: gigs.count ?? 0, rating, reviews, licences: licences.reduce((t, l) => t + (Number(l.deals_count) || 0), 0), remixes: remixListings.length },
    tracks, services: svc, fromPence: svc.map((s) => s.fromPence).filter((n): n is number => n !== null).sort((a, b) => a - b)[0] ?? null,
    upcoming,
    press: {
      highlights, photos, riderUrl: (press?.rider_url as string) ?? null, venues: cleanVenues(press?.venues),
      contact: (press?.booking_contact as string) || null, travels: (press?.travels as string) || null, available: press?.available !== false,
    },
    reach: {
      spotify: Number(snaps.find((r) => r.platform === "spotify" && Number(r.followers) > 0)?.followers) || null,
      youtube: Number(snaps.find((r) => r.platform === "youtube" && Number(r.views) > 0)?.views) || null,
    },
    calendar: nextDays(taken as { day: string; status: string }[], today),
    owner: null,
  };

  if (isOwner) {
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [views, requests] = await Promise.all([
      quiet(admin.from("epk_views").select("viewer_id, viewer_role, created_at").eq("owner_id", id).gte("created_at", since).order("created_at", { ascending: false }).limit(500)),
      admin.from("service_quotes").select("id", { count: "exact", head: true }).eq("seller_id", id).gte("created_at", since),
    ]);
    const bookerIds = [...new Set(views.filter((v) => v.viewer_id && BOOKER_ROLES.includes(String(v.viewer_role))).map((v) => v.viewer_id as string))];
    const canSeeViewers = !!ent?.features.see_profile_viewers;
    let viewers: { id: string; name: string; role: string }[] = [];
    if (canSeeViewers) {
      const ids = [...new Set(views.filter((v) => v.viewer_id).map((v) => v.viewer_id as string))].slice(0, 8);
      const rows = ids.length ? await quiet(admin.from("profiles").select("id, full_name, username, role").in("id", ids)) : [];
      viewers = ids.map((vid) => rows.find((r) => r.id === vid)).filter(Boolean).map((r) => ({ id: r!.id as string, name: displayName(r!), role: roleLabel(r!.role as string, null) }));
    }
    const checks = epkChecks({ avatar: !!p.avatar_url, bio: !!p.bio, genreCity: !!p.genre && !!p.city, links: links.length > 0, tracks: tracks.length > 0, services: svc.length > 0, press: highlights.length > 0 || photos.length > 0 || !!press?.rider_url || epk.press.venues.length > 0 });
    epk.owner = { checks, strength: strength(checks), views30: views.length, bookers30: bookerIds.length, requests30: requests.count ?? 0, canSeeViewers, viewers };
  }
  return epk;
}

/** Counts a view of someone's EPK (once per member per day; owners never count). */
export async function recordView(ownerId: string, viewerId: string | null) {
  if (viewerId === ownerId) return;
  const admin = createAdminClient();
  const day = new Date().toISOString().slice(0, 10);
  let role: string | null = null;
  if (viewerId) {
    const { data: seen } = await admin.from("epk_views").select("id").eq("owner_id", ownerId).eq("viewer_id", viewerId).eq("day", day).limit(1);
    if (seen?.length) return;
    const { data: v } = await admin.from("profiles").select("role").eq("id", viewerId).maybeSingle();
    role = (v?.role as string) ?? null;
  }
  await admin.from("epk_views").insert({ owner_id: ownerId, viewer_id: viewerId, viewer_role: role, day, created_at: new Date().toISOString() });
}
