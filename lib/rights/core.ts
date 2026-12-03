// Rights rules shared by pages and APIs (pure, unit-tested).
export type AssetKind = "work" | "recording";
export const isKind = (k: unknown): k is AssetKind => k === "work" || k === "recording";
export const TABLE: Record<AssetKind, string> = { work: "rights_works", recording: "rights_recordings" };

export const ROLES: Record<AssetKind, { id: string; label: string }[]> = {
  work: [{ id: "writer", label: "Songwriter" }, { id: "composer", label: "Composer" }, { id: "lyricist", label: "Lyricist" }, { id: "publisher", label: "Publisher" }],
  recording: [{ id: "master_owner", label: "Master owner" }, { id: "artist", label: "Artist" }, { id: "producer", label: "Producer" }, { id: "label", label: "Label" }],
};
export const roleLabel = (r: string) => [...ROLES.work, ...ROLES.recording].find((x) => x.id === r)?.label ?? r;

export const EVIDENCE_KINDS = [
  { id: "split_sheet", label: "Signed split sheet" },
  { id: "contract", label: "Contract or agreement" },
  { id: "registration", label: "PRS / PPL / society registration" },
  { id: "session_files", label: "Session files or stems (proof of creation)" },
  { id: "release", label: "Release or distributor record" },
  { id: "other", label: "Other" },
] as const;
export const evidenceLabel = (k: string) => EVIDENCE_KINDS.find((x) => x.id === k)?.label ?? k;

export const STATUS: Record<string, { label: string; tone: "gray" | "amber" | "emerald" | "red" }> = {
  draft: { label: "Draft: add evidence and submit", tone: "gray" },
  pending: { label: "Waiting for GRID to check", tone: "amber" },
  verified: { label: "Verified", tone: "emerald" },
  rejected: { label: "Not verified", tone: "red" },
};

/** "T-123.456.789-0" → "T1234567890"; null if it isn't an ISWC. */
export function cleanIswc(v: unknown): string | null | false {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const s = String(v).toUpperCase().replace(/[^T0-9]/g, "");
  return /^T[0-9]{10}$/.test(s) ? s : false;
}
/** "GB-ABC-26-00001" → "GBABC2600001"; null if empty, false if not an ISRC. */
export function cleanIsrc(v: unknown): string | null | false {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const s = String(v).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(s) ? s : false;
}
export const showIswc = (s: string) => `${s[0]}-${s.slice(1, 4)}.${s.slice(4, 7)}.${s.slice(7, 10)}-${s[10]}`;
export const showIsrc = (s: string) => `${s.slice(0, 2)}-${s.slice(2, 5)}-${s.slice(5, 7)}-${s.slice(7)}`;

export type ShareIn = { party_name: string; username: string | null; role: string; share_pct: number; pro: string | null; ipi: string | null };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Checks the splits a member typed. Up to 20 people; each 0.01–100%. */
export function checkShares(kind: AssetKind, raw: unknown): { shares: ShareIn[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { error: "Add at least one person and their share." };
  if (raw.length > 20) return { error: "Up to 20 people per split." };
  const roles = new Set(ROLES[kind].map((r) => r.id));
  const shares: ShareIn[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const party_name = str(r?.party_name, 120);
    const pct = Math.round(Number(r?.share_pct) * 100) / 100;
    const role = str(r?.role, 30);
    if (!party_name) return { error: "Every share needs a name." };
    if (!roles.has(role)) return { error: `Pick a role for ${party_name}.` };
    if (!(pct > 0 && pct <= 100)) return { error: `${party_name}'s share must be between 0.01% and 100%.` };
    const ipi = str(r?.ipi, 11).replace(/\D/g, "");
    if (ipi && !/^[0-9]{9,11}$/.test(ipi)) return { error: `${party_name}'s IPI number should be 9 to 11 digits.` };
    const username = str(r?.username, 40).replace(/^@/, "");
    shares.push({ party_name, username: username || null, role, share_pct: pct, pro: str(r?.pro, 40) || null, ipi: ipi || null });
  }
  return { shares };
}

export const totalPct = (shares: { share_pct: number | string }[]) => Math.round(shares.reduce((a, s) => a + Number(s.share_pct), 0) * 100) / 100;

/** Why an asset can't be sent for checking yet (empty list = ready). */
export function submitBlockers(a: { status: string; disputed: boolean }, shares: { share_pct: number | string }[], evidenceCount: number) {
  const out: string[] = [];
  if (a.status === "pending") out.push("It's already waiting for GRID to check it.");
  if (a.status === "verified") out.push("It's already verified.");
  if (a.disputed) out.push("Someone else has registered the same code. GRID needs to resolve the dispute first.");
  const t = totalPct(shares);
  if (t !== 100) out.push(`Splits add up to ${t}%. They must add up to 100%.`);
  if (evidenceCount === 0) out.push("Add at least one piece of evidence (for example a signed split sheet).");
  return out;
}

export function safeHttps(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v.trim());
    if (u.protocol !== "https:" || u.username || u.password) return null;
    const s = u.toString();
    return s.length <= 500 ? s : null;
  } catch {
    return null;
  }
}
