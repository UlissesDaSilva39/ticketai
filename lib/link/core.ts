// GRID Link rules shared by the page, the editor and the API. Pure functions
// (no database), so they are unit-tested.
import { createHash } from "crypto";

export type LinkItem = { id: string; title: string; url: string; position: number; active: boolean };
export type LinkPage = {
  user_id: string;
  enabled: boolean;
  headline: string | null;
  featured_url: string | null;
  featured_title: string | null;
  show_events: boolean;
  show_products: boolean;
  ai_enabled: boolean;
  ai_notes: string | null;
  collect_emails: boolean;
};

export const MAX_LINKS = 20;

export const DEFAULT_PAGE = (userId: string): LinkPage => ({
  user_id: userId,
  enabled: true,
  headline: null,
  featured_url: null,
  featured_title: null,
  show_events: true,
  show_products: true,
  ai_enabled: true,
  ai_notes: null,
  collect_emails: true,
});

/** Only real web links: http(s), a real host, no credentials, no javascript: or data: tricks. */
export function safeUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let v = raw.trim();
  if (!v) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password) return null;
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return null;
    const out = u.toString();
    return out.length <= 500 ? out : null;
  } catch {
    return null;
  }
}

export type Platform = { id: string; name: string; color: string };
const PLATFORMS: [RegExp, Platform][] = [
  [/(^|\.)spotify\.com$|^spoti\.fi$/, { id: "spotify", name: "Spotify", color: "#1DB954" }],
  [/(^|\.)music\.apple\.com$/, { id: "apple", name: "Apple Music", color: "#FA243C" }],
  [/(^|\.)(youtube\.com|youtu\.be)$/, { id: "youtube", name: "YouTube", color: "#FF0000" }],
  [/(^|\.)soundcloud\.com$/, { id: "soundcloud", name: "SoundCloud", color: "#FF5500" }],
  [/(^|\.)bandcamp\.com$/, { id: "bandcamp", name: "Bandcamp", color: "#1DA0C3" }],
  [/(^|\.)tiktok\.com$/, { id: "tiktok", name: "TikTok", color: "#111111" }],
  [/(^|\.)instagram\.com$/, { id: "instagram", name: "Instagram", color: "#E1306C" }],
  [/(^|\.)(twitch\.tv)$/, { id: "twitch", name: "Twitch", color: "#9146FF" }],
  [/(^|\.)(beatport\.com)$/, { id: "beatport", name: "Beatport", color: "#01FF95" }],
  [/(^|\.)(deezer\.com)$/, { id: "deezer", name: "Deezer", color: "#A238FF" }],
  [/(^|\.)(tidal\.com)$/, { id: "tidal", name: "TIDAL", color: "#111111" }],
];

/** Which platform a link points to (for its colour and label), or null. */
export function platformOf(url: string): Platform | null {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return PLATFORMS.find(([re]) => re.test(host))?.[1] ?? null;
  } catch {
    return null;
  }
}

/** Profile fields (spotify, youtube…) may hold a full URL or just a handle. */
export function profileLink(value: string | null | undefined, base: string): string | null {
  if (!value) return null;
  return /^https?:\/\//i.test(value) ? safeUrl(value) : safeUrl(`${base}${value.replace(/^@/, "")}`);
}

/** Host of the page someone came from (e.g. "instagram.com"), never the full URL. */
export function referrerHost(ref: string | null, ownHost?: string | null): string | null {
  if (!ref) return null;
  try {
    const h = new URL(ref).hostname.toLowerCase().replace(/^(www|m|l|lm)\./, "");
    if (ownHost && h === ownHost.toLowerCase()) return null;
    return h.slice(0, 100);
  } catch {
    return null;
  }
}

/** Same visitor, same page, same day → same hash. Can't be turned back into an IP. */
export function visitorHash(ip: string, userAgent: string, pageUserId: string, day = new Date().toISOString().slice(0, 10)) {
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "grid";
  return createHash("sha256").update(`${salt}|${day}|${pageUserId}|${ip}|${userAgent}`).digest("hex").slice(0, 32);
}

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|discord|headless|lighthouse|curl|wget|python|node-fetch/i;
/** Link previews and crawlers shouldn't count as visits. */
export const isBot = (ua: string | null) => !ua || BOT.test(ua);

/** Daily totals for a chart: oldest → newest, missing days as 0. */
export function dailySeries(rows: { created_at: string; type: string }[], days: number, now = new Date()) {
  const out: { day: string; views: number; clicks: number }[] = [];
  const idx = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    idx.set(day, out.length);
    out.push({ day, views: 0, clicks: 0 });
  }
  for (const r of rows) {
    const i = idx.get(r.created_at.slice(0, 10));
    if (i === undefined) continue;
    if (r.type === "view") out[i].views++;
    else if (r.type === "click") out[i].clicks++;
  }
  return out;
}

/** "Click-through rate": clicks per visit, as a whole percentage. */
export const ctr = (views: number, clicks: number) => (views ? Math.round((clicks / views) * 1000) / 10 : 0);
