// Pure billing rules (tests and the plan card).
export const COOLING_OFF_DAYS = 14;
const DAY = 86_400_000;

export type Inv = { id: string; status?: string | null; amount_paid?: number; status_transitions?: { paid_at?: number | null } | null };

/** The refund a yearly member can still get (pure, for tests and the card). */
export function refundWindow(interval: string | null | undefined, status: string | null | undefined, inv: Inv | null, now = Date.now()) {
  if (interval !== "year" || status !== "active" || !inv || inv.status !== "paid") return null;
  const paidAt = inv.status_transitions?.paid_at;
  const amount = inv.amount_paid ?? 0;
  if (!paidAt || amount <= 0) return null;
  const until = paidAt * 1000 + COOLING_OFF_DAYS * DAY;
  if (now > until) return null;
  return { amountPence: amount, until: new Date(until).toISOString() };
}

