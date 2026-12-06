// GRID Writers Room: shared rules (safe for browser and server).

export const WRITER_ROLES = [
  { id: "composer", label: "Composer" },
  { id: "lyricist", label: "Lyricist" },
  { id: "topliner", label: "Topliner" },
  { id: "arranger", label: "Arranger" },
  { id: "producer", label: "Producer" },
  { id: "other", label: "Other" },
] as const;
export type WriterRole = (typeof WRITER_ROLES)[number]["id"];
export const isWriterRole = (v: unknown): v is WriterRole => typeof v === "string" && WRITER_ROLES.some((r) => r.id === v);
export const roleName = (r: string) => WRITER_ROLES.find((x) => x.id === r)?.label ?? r;

export const STAGES = [
  { id: "writing", label: "Writing" },
  { id: "splits_agreed", label: "Splits agreed" },
  { id: "registered", label: "Registered" },
  { id: "licensing", label: "Licensing" },
] as const;
export type Stage = (typeof STAGES)[number]["id"];
export const stageIndex = (s: string) => Math.max(0, STAGES.findIndex((x) => x.id === s));

export const MAX_MEMBERS = 10;
export const IPI = /^[0-9]{9,11}$/;

export type ShareInput = { userId: string; role: WriterRole; pct: number; pro?: string | null; ipi?: string | null };

/** Shares must name each writer once, be positive, and add up to exactly 100%. */
export function checkShares(shares: ShareInput[]): string | null {
  if (!shares.length) return "Add at least one writer.";
  const ids = new Set<string>();
  let total = 0;
  for (const s of shares) {
    if (ids.has(s.userId)) return "Each writer can only appear once.";
    ids.add(s.userId);
    if (!isWriterRole(s.role)) return "Pick a role for each writer.";
    if (!(s.pct > 0) || s.pct > 100) return "Each share must be between 0.01% and 100%.";
    if (Math.round(s.pct * 100) !== s.pct * 100) return "Use at most 2 decimal places.";
    if (s.ipi && !IPI.test(s.ipi)) return "An IPI number is 9 to 11 digits.";
    if (s.pro && s.pro.length > 40) return "Society name is too long.";
    total += Math.round(s.pct * 100);
  }
  if (total !== 10000) return `Shares add up to ${(total / 100).toFixed(2)}%. They must add up to exactly 100%.`;
  return null;
}

/** Exactly what each writer signs: fingerprinted so later changes can't be passed off as signed. */
export function sheetCanonical(input: { songId: string; title: string; version: number; masterNote: string | null; shares: { userId: string; name: string; role: string; pct: number; pro: string | null; ipi: string | null }[] }) {
  const shares = [...input.shares].sort((a, b) => a.userId.localeCompare(b.userId)).map((s) => [s.userId, s.name, s.role, Number(s.pct).toFixed(2), s.pro ?? "", s.ipi ?? ""]);
  return JSON.stringify({ doc: "GRID split sheet", song: input.songId, title: input.title, version: input.version, master: input.masterNote ?? "", shares });
}
