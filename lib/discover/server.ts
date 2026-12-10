// Server-only: GRID Discover data, from GRID's own members, events, venues and label pages.
// Public results are shared between visitors for a minute (nothing viewer-specific in here).
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { PUBLIC_PROFILE_COLUMNS } from "@/lib/db/public-columns";
import { displayName, roleLabel } from "@/lib/display";
import { promotedIds } from "@/lib/promote/server";
import { dateRange, isFestival, matches, priceFrom, type Filters } from "./core";
import { markSoldOut } from "@/lib/tickets/availability";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[]> => { const r = await q; return r.error ? [] : ((r.data as Row[]) ?? []); };
const shared = <T,>(kind: string, f: Filters, load: () => Promise<T>) =>
  unstable_cache(load, ["discover-v1", kind, JSON.stringify({ ...f, page: 1 })], { revalidate: 60, tags: ["discover"] })();
const lower = (v: unknown) => String(v ?? "").toLowerCase();
const inCity = (city: string, ...fields: unknown[]) => !city || fields.some((x) => lower(x).includes(city.toLowerCase()));

export type EventCard = { id: string; title: string; start: string; venue: string | null; city: string | null; image: string | null; pricePence: number | null; going: number; featured: boolean; festival: boolean; type: string | null; host: string | null };
export type PersonCard = { id: string; username: string | null; name: string; avatar: string | null; cover: string | null; line: string; city: string | null; genre: string | null; headline: string | null; followers: number; pro: boolean; featured: boolean; fromPence: number | null; serviceId: string | null; rating: number | null; reviews: number; upcoming: number; openTo: string[] };
export type LabelCard = { key: string; name: string; city: string | null; roster: { name: string; avatar: string | null; username: string | null }[]; rosterCount: number; demo: { reviewerId: string; pricePence: number; replyDays: number | null } | null; profile: { username: string | null } | null; verified: boolean };

// ── Events and festivals ────────────────────────────────────────────────
async function loadEvents(f: Filters, festivalsOnly: boolean): Promise<EventCard[]> {
  const admin = createAdminClient();
  const { from, to } = dateRange(f.when);
  let q = admin.from("events").select("*").eq("status", "published").gte("start_date", from.toISOString()).order("start_date", { ascending: true }).limit(200);
  if (to) q = q.lte("start_date", to.toISOString());
  const rows = await quiet(q);
  await markSoldOut(rows); // sold-out ticket types never set the "From" price
  // Venues are looked up separately (works whether or not the database links them).
  const venueIds = [...new Set(rows.map((e) => e.venue_id as string).filter(Boolean))];
  const venues = venueIds.length ? await quiet(admin.from("venues").select("*").in("id", venueIds)) : [];
  const venueOf = new Map(venues.map((v) => [v.id as string, v]));
  const now = Date.now();
  let list = rows.map((e) => {
    const v = venueOf.get(e.venue_id as string) ?? null;
    return {
      id: e.id as string, title: String(e.title ?? "Untitled event"), start: e.start_date as string,
      venue: (v?.name as string) ?? (e.venue_name as string) ?? null, city: (v?.city as string) ?? (e.venue_city as string) ?? null,
      image: (e.hero_image as string) ?? (v?.hero_image as string) ?? (v?.image as string) ?? null,
      pricePence: priceFrom(e.ticket_types), going: 0, featured: !!e.featured_until && Date.parse(String(e.featured_until)) > now,
      festival: isFestival(e), type: (e.event_type as string) ?? null, host: ((e.promoter_id ?? e.organizer_id) as string) ?? null,
      text: [e.title, e.description, v?.name].map(lower).join(" "),
    };
  });
  if (festivalsOnly) list = list.filter((e) => e.festival);
  list = list.filter((e) => inCity(f.city, e.city, e.venue) && (!f.q || e.text.includes(f.q.toLowerCase())) && (!f.chip || e.text.includes(f.chip.toLowerCase())));
  if (f.price === "free") list = list.filter((e) => e.pricePence === 0);
  if (f.price === "under20") list = list.filter((e) => e.pricePence !== null && e.pricePence < 2000);
  const ids = list.slice(0, 60).map((e) => e.id);
  const going = ids.length ? await quiet(admin.from("event_interest").select("event_id").in("event_id", ids).eq("status", "going").limit(5000)) : [];
  const count = new Map<string, number>();
  for (const g of going) count.set(g.event_id as string, (count.get(g.event_id as string) ?? 0) + 1);
  // Featured (boosted) events first, then soonest.
  return list.slice(0, 60).map(({ text: _t, ...e }) => ({ ...e, going: count.get(e.id) ?? 0 })).sort((a, b) => Number(b.featured) - Number(a.featured) || a.start.localeCompare(b.start));
}
export const discoverEvents = (f: Filters) => shared("events", f, () => loadEvents(f, false));
export const discoverFestivals = (f: Filters) => shared("festivals", f, () => loadEvents(f, true));

// ── People (artists, venues, promoters) ─────────────────────────────────
async function loadPeople(f: Filters, roles: string[]): Promise<PersonCard[]> {
  const admin = createAdminClient();
  const rows = await quiet(admin.from("profiles").select(PUBLIC_PROFILE_COLUMNS).eq("is_public", true).in("role", roles).limit(600));
  const list = rows.filter((p) => p.username && inCity(f.city, p.city) && matches(f.q, p.full_name, p.username, p.headline, p.genre, p.bio, p.label) && (!f.chip || f.chip === "Available to book" || f.chip === "Pro" || matches(f.chip, p.genre, p.headline, p.bio)));
  const ids = list.map((p) => p.id as string).slice(0, 300);
  const nowIso = new Date().toISOString();
  const [follows, services, subs, grants, promoted, hosted] = await Promise.all([
    ids.length ? quiet(admin.from("follows").select("target_id").eq("target_type", "user").in("target_id", ids).limit(20000)) : [],
    ids.length ? quiet(admin.from("service_listings").select("id, seller_id, packages, rating_avg, rating_count, status").in("seller_id", ids).eq("status", "active")) : [],
    ids.length ? quiet(admin.from("subscriptions").select("user_id, status").in("user_id", ids).in("status", ["active", "trialing"])) : [],
    ids.length ? quiet(admin.from("pro_grants").select("user_id, expires_at").in("user_id", ids)) : [],
    promotedIds("profile").catch(() => [] as string[]),
    ids.length ? quiet(admin.from("events").select("organizer_id, promoter_id").eq("status", "published").gte("start_date", nowIso).or(`organizer_id.in.(${ids.join(",")}),promoter_id.in.(${ids.join(",")})`).limit(2000)) : [],
  ]);
  const followers = new Map<string, number>(); for (const r of follows) followers.set(r.target_id as string, (followers.get(r.target_id as string) ?? 0) + 1);
  const pro = new Set([...subs.map((s) => s.user_id as string), ...grants.filter((g) => !g.expires_at || String(g.expires_at) > nowIso).map((g) => g.user_id as string)]);
  const up = new Map<string, number>(); for (const e of hosted) for (const k of new Set([e.organizer_id, e.promoter_id].filter(Boolean) as string[])) up.set(k, (up.get(k) ?? 0) + 1);
  const feat = new Set(promoted);
  const out: PersonCard[] = list.slice(0, 300).map((p) => {
    const mine = services.filter((s) => s.seller_id === p.id);
    const priced = mine.map((s) => ({ s, min: Math.min(...((Array.isArray(s.packages) ? s.packages : []) as Row[]).map((x) => Number(x.price_pence)).filter((n) => n > 0)) })).filter((x) => Number.isFinite(x.min)).sort((a, b) => a.min - b.min)[0];
    const reviews = mine.reduce((t, s) => t + (Number(s.rating_count) || 0), 0);
    const rating = reviews ? mine.reduce((t, s) => t + Number(s.rating_avg) * (Number(s.rating_count) || 0), 0) / reviews : null;
    return {
      id: p.id as string, username: (p.username as string) ?? null, name: displayName(p), avatar: (p.avatar_url as string) ?? null, cover: (p.cover_image as string) ?? null,
      line: [roleLabel(p.role as string, p.genre as string), p.city].filter(Boolean).join(" · "), city: (p.city as string) ?? null, genre: (p.genre as string) ?? null, headline: (p.headline as string) ?? null,
      followers: followers.get(p.id as string) ?? 0, pro: pro.has(p.id as string), featured: feat.has(p.id as string),
      fromPence: priced ? priced.min : null, serviceId: (priced?.s.id as string) ?? (mine[0]?.id as string) ?? null, rating, reviews,
      upcoming: up.get(p.id as string) ?? 0, openTo: Array.isArray(p.open_to) ? (p.open_to as string[]) : [],
    };
  });
  const filtered = f.chip === "Available to book" ? out.filter((p) => p.serviceId) : f.chip === "Pro" ? out.filter((p) => p.pro) : out;
  // Featured first, then Pro, then the most followed.
  return filtered.sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.pro) - Number(a.pro) || b.followers - a.followers || b.upcoming - a.upcoming).slice(0, 60);
}
export const discoverArtists = (f: Filters) => shared("artists", f, () => loadPeople(f, ["artist"]));
export const discoverPromoters = (f: Filters) => shared("promoters", f, () => loadPeople(f, ["promoter"]));
export const discoverVenueMembers = (f: Filters) => shared("venue-members", f, () => loadPeople(f, ["venue"]));

/** Venue listings (from venue pages), with how many upcoming events each has. */
export const discoverVenuePlaces = (f: Filters) => shared("venue-places", f, async () => {
  const admin = createAdminClient();
  const rows = (await quiet(admin.from("venues").select("*").limit(400))).filter((v) => inCity(f.city, v.city) && matches(f.q, v.name, v.city, v.description));
  const ids = rows.map((v) => v.id as string).slice(0, 200);
  const ev = ids.length ? await quiet(admin.from("events").select("venue_id").in("venue_id", ids).eq("status", "published").gte("start_date", new Date().toISOString()).limit(5000)) : [];
  const n = new Map<string, number>(); for (const e of ev) n.set(e.venue_id as string, (n.get(e.venue_id as string) ?? 0) + 1);
  return rows.slice(0, 60).map((v) => ({ id: v.id as string, name: String(v.name ?? "Venue"), city: (v.city as string) ?? null, image: (v.hero_image as string) ?? (v.image as string) ?? null, capacity: Number(v.capacity) || null, upcoming: n.get(v.id as string) ?? 0 }))
    .sort((a, b) => b.upcoming - a.upcoming || a.name.localeCompare(b.name));
});

// ── Labels ──────────────────────────────────────────────────────────────
export const discoverLabels = (f: Filters) => shared("labels", f, async (): Promise<LabelCard[]> => {
  const admin = createAdminClient();
  const [orgs, labelProfiles, artists] = await Promise.all([
    quiet(admin.from("orgs").select("id, name, city, kind").eq("kind", "label").limit(300)),
    quiet(admin.from("profiles").select(PUBLIC_PROFILE_COLUMNS).eq("is_public", true).eq("role", "record_company").limit(300)),
    quiet(admin.from("profiles").select("id, full_name, username, avatar_url, label, city").eq("is_public", true).not("label", "is", null).limit(2000)),
  ]);
  const byKey = new Map<string, LabelCard & { memberIds: string[] }>();
  const add = (name: string, city: string | null) => {
    const key = name.trim().toLowerCase();
    if (!key) return null;
    if (!byKey.has(key)) byKey.set(key, { key, name: name.trim(), city, roster: [], rosterCount: 0, demo: null, profile: null, verified: false, memberIds: [] });
    return byKey.get(key)!;
  };
  for (const o of orgs) { const l = add(String(o.name), (o.city as string) ?? null); if (l) { l.verified = true; (l as { orgId?: string }).orgId = o.id as string; } }
  for (const p of labelProfiles) { const l = add(displayName(p), (p.city as string) ?? null); if (l) { l.profile = { username: (p.username as string) ?? null }; l.memberIds.push(p.id as string); } }
  for (const a of artists) { const l = add(String(a.label), null); if (l) { l.rosterCount++; if (l.roster.length < 5) l.roster.push({ name: displayName(a), avatar: (a.avatar_url as string) ?? null, username: (a.username as string) ?? null }); } }
  // Label staff who take paid demos (GRID Promote reviewers) get a "Send a demo" button.
  const orgIds = [...byKey.values()].map((l) => (l as { orgId?: string }).orgId).filter(Boolean) as string[];
  const members = orgIds.length ? await quiet(admin.from("org_members").select("org_id, user_id").in("org_id", orgIds).eq("status", "active")) : [];
  for (const l of byKey.values()) { const oid = (l as { orgId?: string }).orgId; if (oid) l.memberIds.push(...members.filter((m) => m.org_id === oid).map((m) => m.user_id as string)); }
  const allMembers = [...new Set([...byKey.values()].flatMap((l) => l.memberIds))];
  const reviewers = allMembers.length ? await quiet(admin.from("reviewers").select("user_id, price_pence, active, accepts_demos").in("user_id", allMembers).eq("active", true)) : [];
  for (const l of byKey.values()) {
    const r = reviewers.filter((x) => l.memberIds.includes(x.user_id as string) && x.accepts_demos !== false).sort((a, b) => Number(a.price_pence ?? 199) - Number(b.price_pence ?? 199))[0];
    if (r) l.demo = { reviewerId: r.user_id as string, pricePence: Math.max(199, Number(r.price_pence) || 199), replyDays: 7 };
  }
  return [...byKey.values()]
    .filter((l) => !f.city || !l.city || inCity(f.city, l.city))
    .filter((l) => matches(f.q, l.name) && (f.chip !== "Taking demos" || !!l.demo))
    .map(({ memberIds: _m, ...l }) => { const { orgId: _o, ...rest } = l as typeof l & { orgId?: string }; return rest; })
    .sort((a, b) => Number(!!b.demo) - Number(!!a.demo) || Number(b.verified) - Number(a.verified) || b.rosterCount - a.rosterCount)
    .slice(0, 60);
});

/** "Trending in <city>": the most common genres among artists there (real counts). */
export const trendingGenres = (city: string) => unstable_cache(async () => {
  const rows = await quiet(createAdminClient().from("profiles").select("genre, city").eq("is_public", true).not("genre", "is", null).limit(3000));
  const n = new Map<string, number>();
  for (const r of rows) if (inCity(city, r.city)) { const g = String(r.genre).trim(); if (g) n.set(g, (n.get(g) ?? 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([genre, count]) => ({ genre, count }));
}, ["discover-trending", city.toLowerCase()], { revalidate: 300 })();
