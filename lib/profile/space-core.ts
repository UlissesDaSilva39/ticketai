// "My space" on a member's profile: theme, status line, profile song, Top 8 and the Wall.
// Client-safe rules shared by the page, the editor and the API.

export type ThemeId = "grid" | "neon" | "ocean" | "sunset" | "midnight" | "forest";
export type Theme = { id: ThemeId; label: string; cover: string; page: string; accent: string; soft: string; swatch: string };

// Full class strings (Tailwind only keeps classes it can see written out).
export const THEMES: Theme[] = [
  { id: "grid", label: "GRID green", cover: "bg-gradient-to-r from-zinc-900 via-emerald-900 to-emerald-600", page: "bg-[#f4f2ee]", accent: "text-emerald-600", soft: "bg-emerald-50 text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-200", swatch: "bg-gradient-to-br from-zinc-900 to-emerald-600" },
  { id: "neon", label: "Neon", cover: "bg-gradient-to-r from-fuchsia-600 via-pink-500 to-orange-400", page: "bg-fuchsia-50", accent: "text-fuchsia-600", soft: "bg-fuchsia-50 text-fuchsia-900 dark:bg-fuchsia-900/30 dark:text-fuchsia-200", swatch: "bg-gradient-to-br from-fuchsia-600 to-orange-400" },
  { id: "ocean", label: "Ocean", cover: "bg-gradient-to-r from-sky-500 via-blue-700 to-indigo-800", page: "bg-sky-50", accent: "text-sky-600", soft: "bg-sky-50 text-sky-900 dark:bg-sky-900/30 dark:text-sky-200", swatch: "bg-gradient-to-br from-sky-500 to-indigo-800" },
  { id: "sunset", label: "Sunset", cover: "bg-gradient-to-r from-amber-400 via-orange-500 to-rose-600", page: "bg-orange-50", accent: "text-orange-600", soft: "bg-orange-50 text-orange-900 dark:bg-orange-900/30 dark:text-orange-200", swatch: "bg-gradient-to-br from-amber-400 to-rose-600" },
  { id: "midnight", label: "Midnight", cover: "bg-gradient-to-r from-zinc-950 via-violet-900 to-purple-600", page: "bg-violet-50", accent: "text-violet-600", soft: "bg-violet-50 text-violet-900 dark:bg-violet-900/30 dark:text-violet-200", swatch: "bg-gradient-to-br from-zinc-950 to-purple-600" },
  { id: "forest", label: "Forest", cover: "bg-gradient-to-r from-emerald-900 via-green-700 to-lime-500", page: "bg-lime-50", accent: "text-green-700", soft: "bg-lime-50 text-green-900 dark:bg-green-900/30 dark:text-lime-200", swatch: "bg-gradient-to-br from-emerald-900 to-lime-500" },
];
export const themeOf = (id: unknown): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];

export const TOP8 = 8, STATUS_MAX = 100, WALL_MAX = 280;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|uk|ly|me|app|link|xyz)\b)/i;

/** Status line ("In the studio finishing Lagos Nights pt.2"). */
export function cleanStatus(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  const s = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!s) return { ok: true, value: null };
  if (s.length > STATUS_MAX) return { ok: false, error: `Keep your status under ${STATUS_MAX} characters.` };
  if (LINK.test(s)) return { ok: false, error: "Links can't go in your status. Add them in Edit profile." };
  return { ok: true, value: s };
}

/** Top 8: real ids, no repeats, never yourself, at most 8 (order kept). */
export function cleanTop8(raw: unknown, self: string): string[] {
  const out: string[] = [];
  for (const v of Array.isArray(raw) ? raw : []) if (isUuid(v) && v !== self && !out.includes(v.toLowerCase())) out.push(v.toLowerCase());
  return out.slice(0, TOP8);
}

/** A Wall post: short, plain text, no links (stops spam and scams). */
export function cleanWall(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const s = String(raw ?? "").replace(/[\u0000-\u0008\u000B-\u001F]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!s) return { ok: false, error: "Write a message first." };
  if (s.length > WALL_MAX) return { ok: false, error: `Keep it under ${WALL_MAX} characters.` };
  if (LINK.test(s)) return { ok: false, error: "Links aren't allowed on walls. Send them in a message instead." };
  return { ok: true, value: s };
}

/** Reports that hide a Wall post until GRID checks it. */
export const WALL_AUTO_HIDE = 3;
