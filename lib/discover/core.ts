// GRID Discover: pure helpers (unit-tested). Filters come from the page address, so they
// are always cleaned before use and never put inside a database filter string.

export const KINDS = ["events", "artists", "venues", "promoters", "festivals", "labels"] as const;
export type Kind = (typeof KINDS)[number];

export type Filters = { q: string; city: string; when: string; price: string; chip: string; page: number };

/** Plain text only: letters, numbers, spaces and a few safe marks; max 60 characters. */
export const clean = (v: unknown, max = 60) =>
  typeof v === "string" ? v.replace(/[^\p{L}\p{N}\s&'.-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

const WHEN = ["", "tonight", "weekend", "30d"] as const;
const PRICE = ["", "free", "under20"] as const;

export function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const when = one("when"), price = one("price");
  return {
    q: clean(one("q")),
    city: clean(one("city"), 40),
    when: (WHEN as readonly string[]).includes(when) ? when : "",
    price: (PRICE as readonly string[]).includes(price) ? price : "",
    chip: clean(one("chip"), 30),
    page: Math.min(10, Math.max(1, Number.parseInt(one("page"), 10) || 1)),
  };
}

/** Builds a Discover link that keeps the current filters, with some changed. */
export function hrefWith(base: string, f: Filters, change: Partial<Record<keyof Filters, string | number>>) {
  const next = { ...f, ...change, page: change.page ?? 1 };
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(next)) if (v && !(k === "page" && v === 1)) p.set(k, String(v));
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

/** The date range for "Tonight", "This weekend" and "Next 30 days" (UK time is close enough to UTC for listing). */
export function dateRange(when: string, now = new Date()): { from: Date; to: Date | null } {
  const from = new Date(now);
  if (when === "tonight") {
    const to = new Date(now); to.setUTCHours(23, 59, 59, 999);
    // After 23:00 "tonight" runs into the early hours.
    if (now.getUTCHours() >= 23) to.setUTCDate(to.getUTCDate() + 1);
    return { from, to };
  }
  if (when === "weekend") {
    const day = now.getUTCDay(); // 0 Sun … 6 Sat
    const start = new Date(now);
    if (day >= 1 && day <= 4) { start.setUTCDate(now.getUTCDate() + (5 - day)); start.setUTCHours(17, 0, 0, 0); }
    const end = new Date(now);
    end.setUTCDate(now.getUTCDate() + ((7 - day) % 7)); end.setUTCHours(23, 59, 59, 999);
    return { from: start < now ? now : start, to: end };
  }
  if (when === "30d") return { from, to: new Date(now.getTime() + 30 * 864e5) };
  return { from, to: null };
}

/** Cheapest ticket price in pence from an event's ticket types (null when there are none). */
export function priceFrom(ticketTypes: unknown): number | null {
  if (!Array.isArray(ticketTypes) || !ticketTypes.length) return null;
  const prices = ticketTypes.map((t) => Number((t as { price?: unknown })?.price)).filter((n) => Number.isFinite(n) && n >= 0);
  if (!prices.length) return null;
  return Math.round(Math.min(...prices) * 100);
}
export const priceLabel = (pence: number | null) => (pence === null ? "See details" : pence === 0 ? "Free" : `From £${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`);

export const isFestival = (e: { title?: unknown; event_type?: unknown; description?: unknown }) =>
  String(e.event_type ?? "").toLowerCase() === "festival" || /\bfest(ival)?\b/i.test(String(e.title ?? ""));

/** Case-insensitive "contains" across several text fields. */
export const matches = (q: string, ...fields: unknown[]) => !q || fields.some((f) => typeof f === "string" && f.toLowerCase().includes(q.toLowerCase()));

export const GENRES = ["Techno", "House", "Afrobeats", "Amapiano", "Hip-Hop", "R&B", "Jazz", "Drum & Bass", "UK Garage", "Pop", "Indie"];
export const ARTIST_ROLES = ["artist"];
