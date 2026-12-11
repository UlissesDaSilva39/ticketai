// The Splits page: status of each song's split sheet, what needs you, and the summary.
// Pure: safe for client components and tests.
export type SplitSong = {
  id: string; title: string; mine: boolean; updatedAt: string;
  writers: { id: string; name: string; avatar: string | null }[];
  myPct: number | null;
  sheet: { version: number; status: string; createdAt: string; signed: number; total: number; needsMe: boolean; unsigned: string[] } | null;
  listed: boolean; earnedPence: number;
  invite: { by: string; role: string; pct: number | null } | null;
};

export type Status = { key: "invited" | "sign" | "waiting" | "signed" | "solo" | "draft"; label: string; tone: "sky" | "amber" | "emerald" | "gray" };

export function statusOf(s: SplitSong): Status {
  if (s.invite) return { key: "invited", label: "Invitation", tone: "sky" };
  if (!s.sheet) return s.writers.length <= 1 ? { key: "solo", label: "Solo, no sheet yet", tone: "gray" } : { key: "draft", label: "No split sheet yet", tone: "amber" };
  if (s.sheet.status === "signed") return s.sheet.total <= 1 ? { key: "solo", label: "Solo", tone: "gray" } : { key: "signed", label: "Signed", tone: "emerald" };
  if (s.sheet.needsMe) return { key: "sign", label: "Sign now", tone: "sky" };
  return { key: "waiting", label: `${s.sheet.signed} of ${s.sheet.total} signed`, tone: "amber" };
}

export type Need = { songId: string; kind: "invite" | "sign" | "remind" | "start"; text: string };

/** What needs you, most urgent first: invitations, sheets to sign, co-writers to chase, songs with no sheet. */
export function needsYou(list: SplitSong[], now = Date.now()): Need[] {
  const out: Need[] = [];
  const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(/0$/, "")}%`;
  for (const s of list) if (s.invite) out.push({ songId: s.id, kind: "invite", text: `${s.invite.by} invited you to “${s.title}” as ${s.invite.role}${s.invite.pct !== null ? ` with ${pct(s.invite.pct)}` : ""}` });
  for (const s of list) if (!s.invite && s.sheet?.needsMe) out.push({ songId: s.id, kind: "sign", text: `Sign version ${s.sheet.version} of “${s.title}”${s.myPct !== null ? `: your share ${pct(s.myPct)}` : ""}` });
  for (const s of list) {
    if (s.invite || !s.sheet || s.sheet.status !== "pending" || s.sheet.needsMe || !s.sheet.unsigned.length) continue;
    const days = Math.floor((now - Date.parse(s.sheet.createdAt)) / 864e5);
    const who = s.sheet.unsigned.length === 1 ? s.sheet.unsigned[0] : `${s.sheet.unsigned.length} co-writers`;
    out.push({ songId: s.id, kind: "remind", text: `${who} ${s.sheet.unsigned.length === 1 ? "hasn't" : "haven't"} signed “${s.title}” yet${days >= 1 ? ` (sent ${days} day${days === 1 ? "" : "s"} ago)` : ""}` });
  }
  for (const s of list) if (!s.invite && !s.sheet && s.writers.length > 1) out.push({ songId: s.id, kind: "start", text: `“${s.title}” has ${s.writers.length} writers but no split sheet` });
  return out;
}

export function splitsSummary(list: SplitSong[]) {
  const active = list.filter((s) => !s.invite);
  return {
    songs: active.length,
    signed: active.filter((s) => s.sheet?.status === "signed").length,
    waiting: active.filter((s) => s.sheet?.status === "pending").length,
    needs: needsYou(list).length,
    earnedPence: active.reduce((t, s) => t + s.earnedPence, 0),
    unlisted: active.filter((s) => s.sheet?.status === "signed" && !s.listed).map((s) => ({ id: s.id, title: s.title })),
  };
}

/** Checks a quick new split sheet: names, roles and shares that add up to 100%. */
export function checkNewSheet(title: string, rows: { userId: string; pct: number }[]): string | null {
  if (title.trim().length < 1) return "Give the song a title.";
  if (!rows.length) return "Add at least one writer.";
  if (new Set(rows.map((r) => r.userId)).size !== rows.length) return "Each writer can only be on the sheet once.";
  if (rows.some((r) => !(r.pct > 0) || r.pct > 100 || Math.abs(r.pct * 100 - Math.round(r.pct * 100)) > 1e-6)) return "Each share must be more than 0% and at most 2 decimals.";
  const total = Math.round(rows.reduce((t, r) => t + r.pct * 100, 0));
  if (total !== 10000) return `The shares add up to ${total / 100}%. They need to add up to 100%.`;
  return null;
}
