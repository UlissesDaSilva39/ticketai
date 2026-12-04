// Post types for the home composer and feed (pure, unit-tested).
// Old posts have no type and show exactly as before ("update").

export const POST_TYPES = [
  { id: "update", label: "Update", badge: null },
  { id: "release", label: "New release", badge: "New release" },
  { id: "gig", label: "Gig", badge: "Gig" },
  { id: "looking_for", label: "Looking for", badge: "Looking for" },
  { id: "poll", label: "Poll", badge: "Poll" },
] as const;
export type PostType = (typeof POST_TYPES)[number]["id"];
export const isPostType = (v: unknown): v is PostType => POST_TYPES.some((t) => t.id === v);
export const typeBadge = (t: string | null | undefined) => POST_TYPES.find((x) => x.id === t)?.badge ?? null;

/** The one button a post can carry. */
export const CTAS = [
  { id: "listen", label: "Listen" },
  { id: "presave", label: "Pre-save" },
  { id: "buy", label: "Buy" },
  { id: "tickets", label: "Get tickets" },
  { id: "interested", label: "I'm interested" },
  { id: "vote", label: "Vote" },
  { id: "book", label: "Book me" },
] as const;
export type CtaKind = (typeof CTAS)[number]["id"];
export const isCta = (v: unknown): v is CtaKind => CTAS.some((c) => c.id === v);
export const RELEASE_CTAS: CtaKind[] = ["listen", "presave", "buy"];

/** Link addresses we can turn into a player. Anything else is refused. */
export type Embed = { provider: "Spotify" | "YouTube" | "SoundCloud"; src: string; height: number; label: string };
export function embedFor(raw: unknown): Embed | null {
  if (typeof raw !== "string" || raw.length > 300) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
  if (host === "open.spotify.com") {
    const m = /^\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{10,40})/.exec(u.pathname);
    if (!m) return null;
    return { provider: "Spotify", src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, height: m[1] === "track" || m[1] === "episode" ? 152 : 352, label: `Listen on Spotify` };
  }
  if (host === "youtube.com" || host === "music.youtube.com" || host === "youtu.be") {
    const id = host === "youtu.be" ? u.pathname.slice(1) : u.pathname === "/watch" ? u.searchParams.get("v") : /^\/(?:shorts|embed|live)\/([^/]+)/.exec(u.pathname)?.[1];
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    return { provider: "YouTube", src: `https://www.youtube-nocookie.com/embed/${id}`, height: 315, label: "Watch on YouTube" };
  }
  if (host === "soundcloud.com" || host === "on.soundcloud.com") {
    if (!/^\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*\/?$/.test(u.pathname) || u.pathname === "/") return null;
    const clean = `https://soundcloud.com${u.pathname.replace(/\/$/, "")}`;
    return { provider: "SoundCloud", src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(clean)}&color=%23059669&visual=false`, height: 166, label: "Listen on SoundCloud" };
  }
  return null;
}

/** A button link must be https (or a GRID page). Checked when saving AND when showing. */
export function safeCtaUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v || v.length > 300) return null;
  if (v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\")) return v;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

const TAG_RE = /(^|[^\w&])#([A-Za-z][A-Za-z0-9_-]{1,29})/g;
const MENTION_RE = /(^|[^\w@.])@([a-z0-9_.-]{2,30})/gi;
export const MAX_TAGS = 8;
export const MAX_MENTIONS = 10;

/** #genres and #topics written in the text, lower-case, no duplicates. */
export function tagsIn(text: string | null | undefined): string[] {
  const out: string[] = [];
  for (const m of (text ?? "").matchAll(TAG_RE)) {
    const t = m[2].toLowerCase();
    if (!out.includes(t)) out.push(t);
  }
  return out.slice(0, MAX_TAGS);
}
/** @usernames written in the text, lower-case, no duplicates. */
export function mentionsIn(text: string | null | undefined): string[] {
  const out: string[] = [];
  for (const m of (text ?? "").matchAll(MENTION_RE)) {
    const u = m[2].toLowerCase().replace(/[.-]+$/, "");
    if (u.length >= 2 && !out.includes(u)) out.push(u);
  }
  return out.slice(0, MAX_MENTIONS);
}
/** Splits post text into plain text, #tags and @mentions for display (never HTML). */
export type Piece = { kind: "text" | "tag" | "mention"; text: string };
export function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  const re = /(^|[^\w&@.])([#@])([A-Za-z0-9][A-Za-z0-9_.-]{1,29})/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const start = (m.index ?? 0) + m[1].length;
    const word = m[3].replace(/[.-]+$/, "");
    if (m[2] === "#" && !/^[A-Za-z]/.test(word)) continue;
    if (start > last) out.push({ kind: "text", text: text.slice(last, start) });
    out.push({ kind: m[2] === "#" ? "tag" : "mention", text: word });
    last = start + 1 + word.length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Checks the extra fields of a typed post. Returns the columns to save, or an error. */
export function checkExtras(b: Record<string, unknown>, body: string) {
  const post_type: PostType = isPostType(b.post_type) ? b.post_type : "update";
  const link = typeof b.link_url === "string" && b.link_url.trim() ? b.link_url.trim() : null;
  if (link && !embedFor(link)) return { error: "Paste a Spotify, YouTube or SoundCloud link." } as const;
  const cta_kind = isCta(b.cta_kind) ? b.cta_kind : null;
  let cta_url = cta_kind && typeof b.cta_url === "string" && b.cta_url.trim() ? safeCtaUrl(b.cta_url) : null;
  if (cta_kind && typeof b.cta_url === "string" && b.cta_url.trim() && !cta_url) return { error: "The button link must start with https://" } as const;
  if (!cta_url && link && cta_kind && RELEASE_CTAS.includes(cta_kind)) cta_url = embedFor(link) ? link : null;
  const credits = s(b.credits, 200) || null;
  const picked = Array.isArray(b.tags) ? b.tags.filter((t): t is string => typeof t === "string").map((t) => t.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30)).filter(Boolean) : [];
  const tags = [...new Set([...picked, ...tagsIn(body)])].slice(0, MAX_TAGS);
  let release_date: string | null = null;
  if (typeof b.release_date === "string" && b.release_date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.release_date) || isNaN(Date.parse(b.release_date))) return { error: "Pick a valid release date." } as const;
    release_date = b.release_date;
  }
  return {
    cols: {
      post_type,
      link_url: link,
      cta_kind: cta_kind && (cta_url || cta_kind === "tickets" || cta_kind === "interested" || cta_kind === "vote") ? cta_kind : null,
      cta_url,
      credits: post_type === "release" ? credits : null,
      tags: tags.length ? tags : null,
      release_date: post_type === "release" ? release_date : null,
    },
  } as const;
}

/** What the post's button does in the feed. Re-checked at display time. */
export function ctaFor(p: { cta_kind?: string | null; cta_url?: string | null; event_id?: string | null; post_type?: string | null }): { label: string; href: string; external: boolean } | null {
  const kind = isCta(p.cta_kind) ? p.cta_kind : p.post_type === "gig" && p.event_id ? "tickets" : null;
  if (!kind) return null;
  const label = CTAS.find((c) => c.id === kind)!.label;
  if (kind === "tickets" && p.event_id && /^[0-9a-f-]{36}$/i.test(p.event_id)) return { label, href: `/events/${p.event_id}`, external: false };
  const url = safeCtaUrl(p.cta_url);
  if (!url) return null;
  const e = embedFor(url);
  return { label: kind === "listen" && e ? e.label : label, href: url, external: !url.startsWith("/") };
}
