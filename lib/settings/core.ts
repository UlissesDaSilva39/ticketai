// Account & Payments settings: pure helpers (no database), unit-tested.

export type StrengthInput = { avatar_url?: string | null; full_name?: string | null; cover_image?: string | null; bio?: string | null; headline?: string | null; open_to?: unknown; spotify?: string | null; soundcloud?: string | null; youtube?: string | null; instagram?: string | null; website?: string | null };

/** Profile strength from the profile itself (same checks as the profile page, without tracks/services). */
export function profileStrength(p: StrengthInput) {
  const checks = [
    { id: "photo", label: "add a profile photo", done: !!p.avatar_url },
    { id: "name", label: "add your name", done: !!p.full_name && !String(p.full_name).includes("@") },
    { id: "bio", label: "write a headline or bio", done: !!p.bio || !!p.headline },
    { id: "links", label: "add your music links", done: !!(p.spotify || p.soundcloud || p.youtube || p.instagram || p.website) },
    { id: "open", label: "say what you're open to", done: Array.isArray(p.open_to) && p.open_to.length > 0 },
    { id: "cover", label: "add a cover image", done: !!p.cover_image },
  ];
  const done = checks.filter((c) => c.done).length;
  return { pct: Math.round((done / checks.length) * 100), next: checks.find((c) => !c.done)?.label ?? null };
}

/** Which music links are set: "Spotify ✓ · YouTube ✓ · SoundCloud: add it". */
export function musicLinks(p: { spotify?: string | null; youtube?: string | null; soundcloud?: string | null }) {
  const all = [["Spotify", p.spotify], ["YouTube", p.youtube], ["SoundCloud", p.soundcloud]] as const;
  return { set: all.filter(([, v]) => !!v).map(([n]) => n), missing: all.filter(([, v]) => !v).map(([n]) => n) };
}

/** A new password GRID accepts (Supabase also checks it). */
export function passwordProblem(pw: string, confirm: string): string | null {
  if (pw.length < 8) return "Use at least 8 characters.";
  if (pw.length > 72) return "Use 72 characters or fewer.";
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "Use letters and at least one number.";
  if (pw !== confirm) return "The two passwords don't match.";
  return null;
}

export const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()) && e.trim().length <= 254;

/** "since Nov 2026" */
export const memberSince = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : null);

export type Purchase = { id: string; kind: "ticket" | "gear" | "digital" | "service" | "licence" | "coins" | "plan"; title: string; date: string; amountPence: number | null; status: string; href: string | null; receiptUrl: string | null };

/** Newest first, money spent this calendar month (refunded and pending ones don't count). */
export function spentThisMonth(list: Purchase[], now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  return list.filter((p) => p.date >= start && p.amountPence && !/refund|cancel|pending|failed|void/i.test(p.status)).reduce((t, p) => t + (p.amountPence ?? 0), 0);
}
export const byNewest = (list: Purchase[]) => [...list].sort((a, b) => b.date.localeCompare(a.date));
