// GRID Messages: "Celebrate your people" (pure, unit-tested).
// A celebration is an ordinary chat message whose last line is a GRID link:
//   /celebrate/<style>/<kind>/<id>
// so it reads fine anywhere (inbox preview, email) and renders as a card in the chat.

export const STYLES = [
  { id: "congrats", emoji: "🎉", label: "Congrats!", grad: "from-emerald-600 via-emerald-700 to-zinc-900" },
  { id: "fire", emoji: "🔥", label: "This is fire", grad: "from-amber-400 via-orange-500 to-rose-600" },
  { id: "proud", emoji: "🙌", label: "So proud", grad: "from-fuchsia-500 via-purple-700 to-purple-950" },
  { id: "birthday", emoji: "🎂", label: "Happy birthday", grad: "from-pink-400 via-rose-500 to-amber-400" },
] as const;
export type Style = (typeof STYLES)[number]["id"];
export const isStyle = (v: unknown): v is Style => STYLES.some((s) => s.id === v);
export const styleOf = (id: string) => STYLES.find((s) => s.id === id) ?? STYLES[0];

export const KINDS = ["track", "gig", "licence", "birthday", "general"] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (v: unknown): v is Kind => (KINDS as readonly string[]).includes(v as string);

export type Moment = {
  userId: string; name: string; username: string | null; avatar: string | null;
  kind: Kind; refId: string; title: string | null; when: string; label: string;
};

const q = (t: string | null) => (t ? ` “${t}”` : "");
/** The first line of the message (and of the card). */
export function heading(kind: Kind, style: Style, title: string | null) {
  const e = styleOf(style).emoji;
  if (kind === "birthday") return `${e} Happy birthday!`;
  if (kind === "track") return `${e} Congrats on your new track${q(title)}!`;
  if (kind === "gig") return `${e} Good luck with your gig${q(title)}!`;
  if (kind === "licence") return `${e} Congrats on ${title ? `“${title}”` : "your new track"} going up for licensing!`;
  return `${e} Congratulations!`;
}

/** Short reason shown under an avatar in the inbox strip. */
export function reason(kind: Kind, when: string, now = new Date()) {
  if (kind === "birthday") return sameDay(when, now) ? "Birthday today" : "Birthday tomorrow";
  if (kind === "track") return "New track";
  if (kind === "licence") return "Track to license";
  if (kind === "gig") {
    const d = new Date(when);
    const days = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 864e5);
    return days <= 0 ? "Gig today" : days === 1 ? "Gig tomorrow" : `Gig ${d.toLocaleDateString("en-GB", { weekday: "long", timeZone: "Europe/London" })}`;
  }
  return "Celebrate";
}
const startOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const sameDay = (a: string, b: Date) => startOfDay(new Date(a)).getTime() === startOfDay(b).getTime();

export const celebratePath = (style: Style, kind: Kind, id: string) => `/celebrate/${style}/${kind}/${id}`;

/** Builds the message: heading, optional note, optional tip line, then the link. */
export function composeMessage(o: { origin: string; style: Style; kind: Kind; refId: string; title: string | null; note?: string; tipPence?: number }) {
  const lines = [heading(o.kind, o.style, o.title)];
  const note = (o.note ?? "").trim().replace(/\s+\n/g, "\n").slice(0, 500);
  if (note) lines.push(note);
  if (o.tipPence && o.tipPence > 0) lines.push(`🎁 Sent with a £${(o.tipPence / 100).toFixed(o.tipPence % 100 ? 2 : 0)} tip`);
  lines.push(`${o.origin.replace(/\/$/, "")}${celebratePath(o.style, o.kind, o.refId)}`);
  return lines.join("\n");
}

const LINK = /(?:https?:\/\/[^\s/]+)?\/celebrate\/(congrats|fire|proud|birthday)\/(track|gig|licence|birthday|general)\/([0-9a-f-]{36})\b/i;
export type Parsed = { style: Style; kind: Kind; refId: string; heading: string; note: string | null; tip: string | null };
/** Reads a celebration back out of a message body (null for ordinary messages). */
export function parseCelebration(body: string): Parsed | null {
  const m = body.match(LINK);
  if (!m) return null;
  const lines = body.split("\n").map((l) => l.trim()).filter((l) => l && !LINK.test(l));
  const tipLine = lines.find((l) => l.startsWith("🎁"));
  const rest = lines.filter((l) => l !== tipLine);
  return {
    style: m[1].toLowerCase() as Style, kind: m[2].toLowerCase() as Kind, refId: m[3].toLowerCase(),
    heading: (rest[0] ?? "").replace(/^\p{Extended_Pictographic}️?\s*/u, "") || "Congratulations!",
    note: rest.slice(1).join("\n") || null, tip: tipLine ? tipLine.replace(/^🎁\s*/, "") : null,
  };
}

/** Where the card's button goes. */
export function targetHref(kind: Kind, refId: string, username?: string | null) {
  if (kind === "track") return `/post/${refId}`;
  if (kind === "gig") return `/events/${refId}`;
  if (kind === "licence") return `/licensing/deal/${refId}`;
  return username ? `/u/${username}` : `/celebrate/congrats/${kind}/${refId}`;
}
export const actionLabel = (kind: Kind) => (kind === "track" ? "Listen" : kind === "gig" ? "See the gig" : kind === "licence" ? "See the track" : "See profile");

/** Birthday helpers: month 1–12 and a real day for that month (29 Feb allowed). */
export function validBirthday(month: unknown, day: unknown): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  const m = month as number, d = day as number;
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}
/** Is this birthday today or tomorrow (UK time)? Returns the ISO date it falls on, or null. 29 Feb is celebrated on 28 Feb in other years. */
export function birthdaySoon(month: number, day: number, now = new Date()): string | null {
  for (const add of [0, 1]) {
    const d = new Date(now.getTime() + add * 864e5);
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(d).map((p) => [p.type, Number(p.value)]));
    const leap = (parts.year % 4 === 0 && parts.year % 100 !== 0) || parts.year % 400 === 0;
    const bd = month === 2 && day === 29 && !leap ? 28 : day;
    if (parts.month === month && parts.day === bd) return new Date(Date.UTC(parts.year, month - 1, bd, 12)).toISOString();
  }
  return null;
}

/** Most worth celebrating first: birthdays, then new tracks, gigs, licences; one moment per person. */
export function pickMoments(all: Moment[], limit = 12): Moment[] {
  const rank: Record<Kind, number> = { birthday: 0, track: 1, gig: 2, licence: 3, general: 4 };
  const best = new Map<string, Moment>();
  for (const m of all) {
    const cur = best.get(m.userId);
    if (!cur || rank[m.kind] < rank[cur.kind] || (rank[m.kind] === rank[cur.kind] && m.when > cur.when)) best.set(m.userId, m);
  }
  return [...best.values()].sort((a, b) => rank[a.kind] - rank[b.kind] || b.when.localeCompare(a.when)).slice(0, limit);
}

/** Tip choices in coins (1 coin = 1p; creators keep 70%). */
export const TIP_CHOICES = [0, 100, 300, 500, 1000] as const;
