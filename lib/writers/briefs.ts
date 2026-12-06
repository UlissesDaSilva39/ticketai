// GRID Writers Room briefs: shared rules (safe for browser and server).

export const BRIEF_TERMS_VERSION = "GRID-BRF-1.0";
export const BRIEF_TERMS = [
  "Pitched songs may be listened to only to decide whether to license them.",
  "Pitching grants no rights. Any use needs a licence, bought on GRID or agreed in writing with all the writers.",
  "If you want a song, license it through GRID so every writer is paid their share.",
  "Don't copy, re-record or imitate a pitched song to avoid licensing it.",
];
export const USE_TYPES = [
  { id: "sync", label: "Film, TV or game (sync)" },
  { id: "commercial", label: "Brand or advert" },
  { id: "creator", label: "Online video or podcast" },
  { id: "artist", label: "Song for an artist to record" },
] as const;
export type UseType = (typeof USE_TYPES)[number]["id"];
export const labelForUse = (u: string) => USE_TYPES.find((x) => x.id === u)?.label ?? u;

export type BriefInput = { title: string; company: string | null; description: string; useType: UseType; budgetMin: number | null; budgetMax: number | null; genres: string[]; deadline: string | null };

export function checkBrief(b: BriefInput, today = new Date().toISOString().slice(0, 10)): string | null {
  if (b.title.length < 5 || b.title.length > 120) return "Give the brief a title (5 to 120 characters).";
  if (b.description.length < 20 || b.description.length > 3000) return "Describe what you need (at least 20 characters).";
  if (!USE_TYPES.some((u) => u.id === b.useType)) return "Choose what the music is for.";
  for (const v of [b.budgetMin, b.budgetMax]) if (v !== null && !(Number.isInteger(v) && v >= 0 && v <= 10_000_000)) return "Budgets must be between £0 and £100,000.";
  if (b.budgetMin !== null && b.budgetMax !== null && b.budgetMin > b.budgetMax) return "The minimum budget is higher than the maximum.";
  if (b.genres.length > 5 || b.genres.some((g) => !g || g.length > 30)) return "Up to 5 genres.";
  if (b.deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(b.deadline) || b.deadline < today)) return "The deadline must be today or later.";
  return null;
}

export const gbpShort = (p: number) => `£${(p / 100).toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
export function budgetText(min: number | null, max: number | null) {
  if (min !== null && max !== null) return min === max ? gbpShort(min) : `${gbpShort(min)}–${gbpShort(max)}`;
  if (max !== null) return `up to ${gbpShort(max)}`;
  if (min !== null) return `from ${gbpShort(min)}`;
  return "Budget to discuss";
}
export function closesText(deadline: string | null, now = Date.now()) {
  if (!deadline) return null;
  const days = Math.ceil((Date.parse(`${deadline}T23:59:59Z`) - now) / 864e5);
  if (days < 0) return "Closed";
  if (days === 0) return "Closes today";
  if (days === 1) return "Closes tomorrow";
  return days <= 14 ? `Closes in ${days} days` : `Closes ${new Date(`${deadline}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}
