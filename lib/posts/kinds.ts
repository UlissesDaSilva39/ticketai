// Post types for the home composer and feed (pure, unit-tested).
// Old posts have no type and show exactly as before ("update").

export const POST_TYPES = [
  { id: "update", label: "Update", badge: null },
  { id: "release", label: "New release", badge: "New release" },
  { id: "gig", label: "Gig", badge: "Gig" },
  { id: "looking_for", label: "Looking for", badge: "Looking for" },
  { id: "poll", label: "Poll", badge: "Poll" },
  { id: "sell", label: "Sell", badge: "For sale" },
  { id: "wanted", label: "Wanted", badge: "Wanted" },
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

// ── Looking for (part B) ────────────────────────────────────────────────
export const LOOKING_ROLES = [
  { id: "vocalist", label: "Vocalist", service: "musician" },
  { id: "musician", label: "Musician", service: "musician" },
  { id: "producer", label: "Producer", service: null },
  { id: "songwriter", label: "Songwriter", service: null },
  { id: "dj", label: "DJ", service: "dj" },
  { id: "engineer", label: "Mix / master engineer", service: "engineer" },
  { id: "videographer", label: "Videographer", service: null },
  { id: "venue", label: "Venue", service: null },
  { id: "promoter", label: "Promoter", service: null },
  { id: "manager", label: "Manager", service: null },
] as const;
export type LookingRole = (typeof LOOKING_ROLES)[number]["id"];
export const roleLabel = (r: string) => LOOKING_ROLES.find((x) => x.id === r)?.label ?? r;
/** GRID Services categories that match the roles someone is looking for. */
export const serviceCategoriesFor = (roles: string[]) => [...new Set(roles.map((r) => LOOKING_ROLES.find((x) => x.id === r)?.service).filter(Boolean))] as string[];

// ── Polls (part B) ──────────────────────────────────────────────────────
export const POLL_DAYS = [1, 3, 7] as const;
export const MAX_POLL_OPTIONS = 4;

/** Poll and Looking-for fields. Returns the columns to save, or an error. */
export function checkPollAndLooking(b: Record<string, unknown>, postType: PostType, now = Date.now()) {
  if (postType === "poll") {
    const opts = Array.isArray(b.poll_options) ? b.poll_options.map((o) => s(o, 80)).filter(Boolean) : [];
    const unique = [...new Set(opts.map((o) => o.toLowerCase()))];
    if (opts.length < 2) return { error: "A poll needs at least 2 options." } as const;
    if (opts.length > MAX_POLL_OPTIONS) return { error: `A poll can have up to ${MAX_POLL_OPTIONS} options.` } as const;
    if (unique.length !== opts.length) return { error: "Each poll option must be different." } as const;
    const days = POLL_DAYS.includes(Number(b.poll_days) as 1 | 3 | 7) ? Number(b.poll_days) : 3;
    return { cols: { poll_options: opts, poll_closes_at: new Date(now + days * 86400000).toISOString(), cta_kind: "vote" as CtaKind } } as const;
  }
  if (postType === "looking_for") {
    const roles = Array.isArray(b.looking_roles) ? [...new Set(b.looking_roles.filter((r): r is string => LOOKING_ROLES.some((x) => x.id === r)))].slice(0, 6) : [];
    if (!roles.length) return { error: "Pick who you're looking for." } as const;
    return { cols: { looking_roles: roles, looking_where: s(b.looking_where, 80) || null, looking_when: s(b.looking_when, 80) || null, looking_budget: s(b.looking_budget, 80) || null, cta_kind: "interested" as CtaKind } } as const;
  }
  return { cols: {} } as const;
}

/** Poll results: counts per option and percentages that add up to 100. */
export function pollResults(options: string[], votes: number[]) {
  const counts = options.map((_, i) => votes.filter((v) => v === i).length);
  const total = counts.reduce((a, b) => a + b, 0);
  const pct = counts.map((c) => (total ? Math.floor((c / total) * 100) : 0));
  // hand out the rounding remainder to the largest remainders
  let left = total ? 100 - pct.reduce((a, b) => a + b, 0) : 0;
  const order = counts.map((c, i) => ({ i, r: total ? (c / total) * 100 - pct[i] : 0 })).sort((a, b) => b.r - a.r);
  for (const o of order) { if (left <= 0) break; pct[o.i]++; left--; }
  return { counts, total, pct };
}

// ── Who sees it & when (part C) ─────────────────────────────────────────
export const AUDIENCES = [
  { id: "everyone", label: "Everyone", hint: "Anyone on GRID" },
  { id: "followers", label: "My followers", hint: "Only people who follow you" },
  { id: "backstage", label: "Backstage members", hint: "Only your paying Backstage members" },
] as const;
export type Audience = (typeof AUDIENCES)[number]["id"];
export const isAudience = (v: unknown): v is Audience => AUDIENCES.some((a) => a.id === v);
export const SCHEDULE_MIN_MS = 5 * 60 * 1000;
export const SCHEDULE_MAX_MS = 90 * 86400000;

/** Audience and publish time. A scheduled post must be 5 minutes to 90 days ahead. */
export function checkAudienceSchedule(b: Record<string, unknown>, now = Date.now()) {
  const audience: Audience = isAudience(b.audience) ? b.audience : "everyone";
  let publish_at: string | null = null;
  if (typeof b.publish_at === "string" && b.publish_at) {
    const t = Date.parse(b.publish_at);
    if (isNaN(t)) return { error: "Pick a valid date and time." } as const;
    if (t < now + SCHEDULE_MIN_MS) return { error: "Schedule it at least 5 minutes from now, or post it now." } as const;
    if (t > now + SCHEDULE_MAX_MS) return { error: "You can schedule up to 90 days ahead." } as const;
    publish_at = new Date(t).toISOString();
  }
  return { cols: { audience, publish_at } } as const;
}

/** Same rule as the database's post_visible_to(), for code that reads posts with the server key. */
export function visibleTo(p: { author_id: string; audience?: string | null; publish_at?: string | null }, viewer: string | null, follows: Set<string>, backstageOf: Set<string>, now = Date.now()) {
  if (viewer && viewer === p.author_id) return true;
  if (p.publish_at && Date.parse(p.publish_at) > now) return false;
  const aud = p.audience ?? "everyone";
  if (aud === "everyone") return true;
  if (!viewer) return false;
  if (aud === "followers") return follows.has(p.author_id);
  if (aud === "backstage") return backstageOf.has(p.author_id);
  return false;
}
export const isPublicNow = (p: { audience?: string | null; publish_at?: string | null }, now = Date.now()) => (p.audience ?? "everyone") === "everyone" && (!p.publish_at || Date.parse(p.publish_at) <= now);

// ── Wanted (shop part D2) ───────────────────────────────────────────────
export const WANTED_KINDS = [
  { id: "beat", label: "Beat" },
  { id: "licence", label: "Licence" },
  { id: "service", label: "Service" },
  { id: "sample_pack", label: "Sample pack" },
  { id: "gear", label: "Gear" },
  { id: "merch", label: "Merch" },
] as const;
export type WantedKind = (typeof WANTED_KINDS)[number]["id"];
export const WANTED_LICENCES = [
  { id: "creator", label: "Creator" },
  { id: "commercial", label: "Commercial" },
  { id: "sync", label: "Sync" },
] as const;
export const wantedLabel = (k: string | null | undefined, licence?: string | null) => {
  const base = WANTED_KINDS.find((x) => x.id === k)?.label ?? "Anything";
  const l = WANTED_LICENCES.find((x) => x.id === licence)?.label;
  return k === "licence" && l ? `${base} · ${l}` : base;
};

/** Wanted fields: what, licence type, budget (£ → pence) and needed-by date. */
export function checkWanted(b: Record<string, unknown>, now = Date.now()) {
  const kind = WANTED_KINDS.find((k) => k.id === b.wanted_kind)?.id;
  if (!kind) return { error: "Pick what you want to buy." } as const;
  const licence = kind === "licence" ? WANTED_LICENCES.find((l) => l.id === b.wanted_licence)?.id ?? null : null;
  let budget: number | null = null;
  const raw = typeof b.wanted_budget === "string" || typeof b.wanted_budget === "number" ? String(b.wanted_budget).replace(/[£,\s]/g, "") : "";
  if (raw) {
    if (!/^\d+(\.\d{1,2})?$/.test(raw)) return { error: "The budget should be an amount like 300 or 49.99." } as const;
    budget = Math.round(Number(raw) * 100);
    if (budget < 100 || budget > 10_000_000) return { error: "The budget should be between £1 and £100,000." } as const;
  }
  let by: string | null = null;
  if (typeof b.wanted_by === "string" && b.wanted_by) {
    const t = Date.parse(b.wanted_by + "T23:59:59Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.wanted_by) || isNaN(t)) return { error: "Pick a valid date." } as const;
    if (t < now) return { error: "The date has already passed." } as const;
    if (t > now + 366 * 86400000) return { error: "Pick a date within a year." } as const;
    by = b.wanted_by;
  }
  return { cols: { wanted_kind: kind, wanted_licence: licence, wanted_budget_pence: budget, wanted_by: by } } as const;
}
