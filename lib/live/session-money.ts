// GRID Sessions part 2: prices, shares and who gets paid or refunded.
// Pure (unit-tested): shared by the browser and the server.

export type PurchaseKind = "ticket" | "priority" | "slot";

/** The host's share of each paid extra (GRID keeps the rest). */
export const HOST_SHARES: Record<PurchaseKind, number> = { ticket: 0.9, priority: 0.7, slot: 0.85 };
export const hostEarn = (kind: PurchaseKind, pence: number) => Math.floor(pence * HOST_SHARES[kind]);

export const LIMITS = {
  ticket: { min: 100, max: 50000 },
  priority: { min: 100, max: 5000 },
  slot: { min: 100, max: 10000 },
  slots: { min: 1, max: 50 },
  replayDays: { min: 1, max: 90 },
} as const;
export const DEFAULT_REPLAY_DAYS = 30;

/** In live_streams.provider_ref for paid sessions: the real link is kept private. */
export const PRIVATE_REF = "private";

export const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** "12", "12.50", "£8" -> pence; "" / null -> null; anything else -> NaN. */
export function poundsToPence(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) : NaN;
  const s = String(v).trim().replace(/^£/, "");
  if (!s) return null;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100);
}

export type PaidExtras = { ticket_pence: number | null; backstage_free: boolean; priority_pence: number | null; slot_pence: number | null; slot_count: number | null; replay_days: number | null };
export const NO_EXTRAS: PaidExtras = { ticket_pence: null, backstage_free: false, priority_pence: null, slot_pence: null, slot_count: null, replay_days: null };

const inRange = (n: number | null, r: { min: number; max: number }) => n === null || (Number.isInteger(n) && n >= r.min && n <= r.max);

/** Checks the "Make money" part of the host form (prices in pounds). */
export function checkPaidExtras(b: Record<string, unknown>): { cols: PaidExtras } | { error: string } {
  const ticket = poundsToPence(b.ticketPounds);
  const priority = poundsToPence(b.priorityPounds);
  const slot = poundsToPence(b.slotPounds);
  if (Number.isNaN(ticket) || !inRange(ticket, LIMITS.ticket)) return { error: "Ticket price must be between £1 and £500." };
  if (Number.isNaN(priority) || !inRange(priority, LIMITS.priority)) return { error: "Priority questions must cost between £1 and £50." };
  if (Number.isNaN(slot) || !inRange(slot, LIMITS.slot)) return { error: "Feedback slots must cost between £1 and £100." };
  const count = slot === null ? null : Math.round(Number(b.slotCount));
  if (slot !== null && !inRange(Number.isFinite(count) ? count : NaN, LIMITS.slots)) return { error: "Open between 1 and 50 feedback slots." };
  const days = ticket === null ? null : b.replayDays === null || b.replayDays === undefined || b.replayDays === "" || b.replayDays === 0 ? null : Math.round(Number(b.replayDays));
  if (days !== null && !inRange(Number.isFinite(days) ? days : NaN, LIMITS.replayDays)) return { error: "Replays can stay up for 1 to 90 days." };
  return { cols: { ticket_pence: ticket, backstage_free: ticket !== null && b.backstageFree === true, priority_pence: priority, slot_pence: slot, slot_count: slot === null ? null : count, replay_days: days } };
}

export type SessionState = { status: "scheduled" | "live" | "ended"; startedAt: string | null; endedAt: string | null; replayDays: number | null };

/** Can a ticket still be bought? (Live, coming up, or the replay window after it ended.) */
export function ticketOnSale(s: SessionState, hasReplay: boolean, now = Date.now()): boolean {
  if (s.status !== "ended") return true;
  return hasReplay && replayOpen(s, now);
}

/** Is the replay still up? */
export function replayOpen(s: SessionState, now = Date.now()): boolean {
  if (s.status !== "ended" || !s.startedAt || !s.replayDays) return false;
  const end = s.endedAt ? Date.parse(s.endedAt) : now;
  return now <= end + s.replayDays * 86400000;
}

export type PurchaseRow = { id: string; kind: PurchaseKind; status: string; paid_at: string | null; slot_state?: string | null; question_answered?: boolean; question_hidden?: boolean };

/**
 * What to do with a paid purchase: pay the host ("earn"), give the money back ("refund") or wait ("keep").
 *  - Session cancelled (ended without ever starting): refund everything.
 *  - Ticket: earned once the session has ended (tickets bought for the replay are earned straight away).
 *  - Priority question: earned when answered; refunded if hidden or still unanswered when the session ends.
 *  - Feedback slot: earned when played; refunded if skipped or not played when the session ends.
 */
export function settleAction(p: PurchaseRow, s: SessionState): "earn" | "refund" | "keep" {
  if (p.status !== "paid") return "keep";
  const ended = s.status === "ended";
  if (ended && !s.startedAt) return "refund";
  if (p.kind === "ticket") return ended ? "earn" : "keep";
  if (p.kind === "priority") {
    if (p.question_hidden) return "refund";
    if (p.question_answered) return "earn";
    return ended ? "refund" : "keep";
  }
  if (p.slot_state === "played") return "earn";
  if (p.slot_state === "skipped") return "refund";
  return ended ? "refund" : "keep";
}

/** Earnings summary for the host after a session. */
export function earningsSummary(rows: { kind: PurchaseKind; status: string; amount_pence: number; host_earn_pence: number }[], tipsEarnPence: number) {
  const by = (k: PurchaseKind) => rows.filter((r) => r.kind === k);
  const earned = (k: PurchaseKind) => by(k).filter((r) => r.status === "earned");
  const sum = (xs: { host_earn_pence: number }[]) => xs.reduce((a, r) => a + r.host_earn_pence, 0);
  const pending = rows.filter((r) => r.status === "paid" || r.status === "refunding");
  const refunded = rows.filter((r) => r.status === "refunded");
  const out = {
    tickets: { count: earned("ticket").length, pence: sum(earned("ticket")) },
    priority: { count: earned("priority").length, pence: sum(earned("priority")) },
    slots: { count: earned("slot").length, pence: sum(earned("slot")) },
    tipsPence: tipsEarnPence,
    pending: { count: pending.length, pence: sum(pending) },
    refunded: { tickets: refunded.filter((r) => r.kind === "ticket").length, priority: refunded.filter((r) => r.kind === "priority").length, slots: refunded.filter((r) => r.kind === "slot").length },
  };
  return { ...out, totalPence: out.tickets.pence + out.priority.pence + out.slots.pence + tipsEarnPence };
}
