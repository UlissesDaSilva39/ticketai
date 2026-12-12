// GRID EPK: shared (client-safe) rules.
export const MAX_HIGHLIGHTS = 6, MAX_PHOTOS = 6;
/** Roles that count as "promoters" in EPK view stats (people who book artists). */
export const BOOKER_ROLES = ["promoter", "venue", "industry", "a_and_r", "record_company", "organizer", "organiser", "label"];

export type Highlight = { text: string; url: string | null };
export type Check = { id: string; label: string; done: boolean; href: string };

export const httpsUrl = (v: unknown, max = 500): string | null => (typeof v === "string" && /^https:\/\/[^\s<>"']+$/.test(v.trim()) && v.trim().length <= max ? v.trim() : null);

/** EPK strength: what a promoter needs to book you. */
export function epkChecks(e: { avatar: boolean; bio: boolean; genreCity: boolean; links: boolean; tracks: boolean; services: boolean; press: boolean }): Check[] {
  return [
    { id: "photo", label: "Profile photo", done: e.avatar, href: "/profile/edit" },
    { id: "bio", label: "Bio", done: e.bio, href: "/profile/edit" },
    { id: "genre", label: "Genre and city", done: e.genreCity, href: "/profile/edit" },
    { id: "links", label: "Music or social links", done: e.links, href: "/profile/edit" },
    { id: "tracks", label: "A track people can play", done: e.tracks, href: "/home" },
    { id: "services", label: "A bookable service with a price", done: e.services, href: "/services/new" },
    { id: "press", label: "Press highlights, photos or a tech rider", done: e.press, href: "#press-edit" },
  ];
}
export const strength = (c: Check[]) => Math.round((c.filter((x) => x.done).length / c.length) * 100);

// ---- Booking one-sheet (promoters & venues) ----
export const MAX_VENUES = 12;

/** "Played at" venue names: trimmed, no duplicates, short. */
export function cleanVenues(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,\n]/) : [];
  const out: string[] = [];
  for (const v of list) {
    const s = String(v ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
    if (s && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out.slice(0, MAX_VENUES);
}

const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const PHONE = /(\+?\d[\d\s().-]{7,}\d)/;
/**
 * Booking contact line ("Management: Echo Chamber"). Emails and phone numbers are kept off the page:
 * bookers reach the artist through GRID messages, so the booking stays covered by GRID's held payment.
 */
export function cleanContact(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  const s = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (!s) return { ok: true, value: null };
  if (s.length > 120) return { ok: false, error: "Keep the booking contact under 120 characters." };
  if (EMAIL.test(s) || PHONE.test(s)) return { ok: false, error: "Leave out emails and phone numbers. Bookers reach you through GRID messages, so your payment stays protected." };
  return { ok: true, value: s };
}

/** "Travels" line, e.g. "UK-wide" or "Europe". */
export const cleanTravels = (raw: unknown) => { const s = String(raw ?? "").trim().replace(/\s+/g, " ").slice(0, 40); return s || null; };

export type CalDay = { day: string; d: number; status: "free" | "blocked" | "booked" };
/** The next `n` days from `today` (YYYY-MM-DD, UTC dates) with the seller's blocked/booked days marked. */
export function nextDays(taken: { day: string; status: string }[], today: string, n = 28): CalDay[] {
  const map = new Map(taken.map((t) => [String(t.day).slice(0, 10), t.status === "booked" ? "booked" as const : "blocked" as const]));
  const start = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const day = new Date(start + i * 864e5).toISOString().slice(0, 10);
    return { day, d: Number(day.slice(8)), status: map.get(day) ?? "free" };
  });
}

export const compactNum = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M` : n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "")}k` : n.toLocaleString("en-GB"));

/** The four numbers a booker looks at first: streaming reach, shows played, rating. Falls back to GRID numbers. */
export function keyStats(s: { spotify: number | null; youtube: number | null; followers: number; gigs: number; rating: number | null; reviews: number; licences: number; remixes: number }) {
  const out = [
    s.spotify ? { v: compactNum(s.spotify), l: "Spotify followers" } : null,
    s.youtube ? { v: compactNum(s.youtube), l: "YouTube views" } : null,
    s.gigs ? { v: String(s.gigs), l: s.gigs === 1 ? "Show played" : "Shows played" } : null,
    s.rating ? { v: `${s.rating.toFixed(1)} ★`, l: `${s.reviews} review${s.reviews === 1 ? "" : "s"}` } : null,
    s.followers ? { v: compactNum(s.followers), l: s.followers === 1 ? "Follower on GRID" : "Followers on GRID" } : null,
    s.licences ? { v: String(s.licences), l: s.licences === 1 ? "Licence sold" : "Licences sold" } : null,
    s.remixes ? { v: String(s.remixes), l: s.remixes === 1 ? "Official remix" : "Official remixes" } : null,
  ].filter(Boolean) as { v: string; l: string }[];
  return out.slice(0, 4);
}
