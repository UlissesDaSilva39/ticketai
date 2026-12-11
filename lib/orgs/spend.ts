// GRID Business Admin Center: spending limits, budget and approvals.
// Pure and unit-tested; the API routes check these before acting.
import { can, type Role } from "./core";

export const SPEND_KINDS = [
  { id: "booking", label: "Booking an artist" },
  { id: "ad", label: "Ad or boost" },
  { id: "service", label: "Hiring a service" },
  { id: "purchase", label: "Buying gear or merch" },
  { id: "other", label: "Something else" },
] as const;
export type SpendKind = (typeof SPEND_KINDS)[number]["id"];
export const isSpendKind = (k: unknown): k is SpendKind => SPEND_KINDS.some((x) => x.id === k);
export const spendKindLabel = (k: string) => SPEND_KINDS.find((x) => x.id === k)?.label ?? "Spend";

export type OrgSettings = { monthly_budget_pence: number | null; default_limit_pence: number; ads_need_approval: boolean };
export const DEFAULT_SETTINGS: OrgSettings = { monthly_budget_pence: null, default_limit_pence: 0, ads_need_approval: true };

/** Owners and admins never need to ask. Members ask when over their limit, or for ads if the team says so. */
export function needsApproval(role: Role, kind: SpendKind, amountPence: number, limitPence: number | null, s: OrgSettings): boolean {
  if (can(role, "manage_team")) return false;
  if (kind === "ad" && s.ads_need_approval) return true;
  if (limitPence === null) return false;
  return amountPence > limitPence;
}

/** The member's own limit, or the team default when none has been set. */
export function limitFor(memberLimit: number | null | undefined, hasRow: boolean, s: OrgSettings): number | null {
  return hasRow ? (memberLimit ?? null) : s.default_limit_pence;
}

/** Who can decide: admins and owners, never on their own request. */
export function canDecide(role: Role, me: string, requesterId: string | null): boolean {
  return can(role, "manage_team") && requesterId !== me;
}

/** Can this request still change (and to what)? */
export function nextStatus(current: string, action: "approve" | "decline" | "cancel"): "approved" | "declined" | "cancelled" | null {
  if (current !== "waiting") return null;
  return action === "approve" ? "approved" : action === "decline" ? "declined" : "cancelled";
}

/** "£12.50" from pence; whole pounds without decimals. */
export function gbp(pence: number): string {
  const p = Math.round(pence);
  return p % 100 === 0 ? `£${(p / 100).toLocaleString("en-GB")}` : `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "420" / "420.50" / "£1,200" → pence, or null if it isn't a sensible amount. */
export function parsePounds(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 && v <= 1_000_000 ? Math.round(v * 100) : null;
  if (typeof v !== "string") return null;
  const s = v.replace(/[£,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= 1_000_000 ? Math.round(n * 100) : null;
}

export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Approved spend this month vs the budget. */
export function budgetUse(approved: { amount_pence: number; decided_at: string | null; created_at: string }[], budget: number | null, now = new Date()) {
  const from = monthStart(now).getTime();
  const spent = approved.reduce((t, r) => (new Date(r.decided_at ?? r.created_at).getTime() >= from ? t + r.amount_pence : t), 0);
  return { spent, budget, left: budget === null ? null : budget - spent, over: budget !== null && spent > budget, pct: budget ? Math.min(100, Math.round((spent / budget) * 100)) : null };
}

/** Would approving this take the team over its monthly budget? */
export function wouldGoOver(spent: number, amount: number, budget: number | null): boolean {
  return budget !== null && spent + amount > budget;
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
/** Spreadsheet of decisions for the accountant (formula-safe). */
export function spendCsv(rows: { created_at: string; kind: string; title: string; amount_pence: number; status: string; requester: string; decided_by: string; decided_at: string | null; auto_approved: boolean }[]): string {
  const head = ["Date", "Type", "What", "Amount (GBP)", "Status", "Asked by", "Decided by", "Decided on"];
  const body = rows.map((r) => [r.created_at.slice(0, 10), spendKindLabel(r.kind), r.title, (r.amount_pence / 100).toFixed(2), r.auto_approved ? "approved (within limit)" : r.status, r.requester, r.auto_approved ? "" : r.decided_by, r.decided_at?.slice(0, 10) ?? ""].map(csvCell).join(","));
  return [head.join(","), ...body].join("\n") + "\n";
}

/** The four apps tiles' stats in plain words. */
export function tileStat(kind: "sell" | "services" | "hire" | "ads" | "groups", n: number | null): string | null {
  if (n === null) return null;
  switch (kind) {
    case "sell": return n ? `${n} order${n === 1 ? "" : "s"} to send` : "No orders waiting";
    case "services": return n ? `${n} job${n === 1 ? "" : "s"} in progress` : "Nothing in progress";
    case "hire": return n ? `${n} gig${n === 1 ? "" : "s"} or job${n === 1 ? "" : "s"} posted` : "Post one for free";
    case "ads": return n ? `${n} running` : "Nothing running";
    case "groups": return n ? `${n} group${n === 1 ? "" : "s"}` : "Start one";
  }
}
