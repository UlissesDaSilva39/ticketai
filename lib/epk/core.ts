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
