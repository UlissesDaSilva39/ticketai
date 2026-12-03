// Plain-English names and maths for the money ledger (pure, unit-tested).
export const LEDGER_KINDS: Record<string, string> = {
  ticket_sale: "Ticket sale", ticket_refund: "Ticket refund",
  marketplace_sale: "Beat / pack / merch sale", gear_sale: "Gear sale (held)", sale_refund: "Marketplace refund", gear_release: "Gear payment released",
  service_payment: "Service payment (held)", service_refund: "Service refund", service_release: "Service completed",
  payout: "Withdrawal paid", membership: "Backstage membership", tip: "Tip", tip_reversed: "Tip reversed",
  demo_payment: "Paid demo", demo_refund: "Demo refund",
};
export const kindName = (k: string) => LEDGER_KINDS[k] ?? k;

export type LedgerRow = { kind: string; gross_pence: number; fee_pence: number; net_pence: number };

/** Month totals. "Money in" = what payers paid minus refunds; payouts are money leaving to members' banks. */
export function ledgerTotals(rows: LedgerRow[]) {
  const byKind = new Map<string, { kind: string; n: number; gross: number; fee: number; net: number }>();
  let moneyIn = 0, fees = 0, earned = 0, payouts = 0;
  for (const r of rows) {
    const k = byKind.get(r.kind) ?? { kind: r.kind, n: 0, gross: 0, fee: 0, net: 0 };
    k.n++; k.gross += r.gross_pence; k.fee += r.fee_pence; k.net += r.net_pence;
    byKind.set(r.kind, k);
    moneyIn += r.gross_pence;
    fees += r.fee_pence;
    if (r.kind === "payout") payouts += -r.net_pence; else earned += r.net_pence;
  }
  return { moneyIn, fees, earned, payouts, byKind: [...byKind.values()].sort((a, b) => Math.abs(b.gross) + Math.abs(b.net) - (Math.abs(a.gross) + Math.abs(a.net))) };
}

/** "2026-12" → [start, end) in UTC; anything else → this month. */
export function monthRange(m: string | undefined, now = new Date()) {
  const ok = /^\d{4}-(0[1-9]|1[0-2])$/.test(m ?? "");
  const y = ok ? Number(m!.slice(0, 4)) : now.getUTCFullYear();
  const mo = ok ? Number(m!.slice(5, 7)) - 1 : now.getUTCMonth();
  const start = new Date(Date.UTC(y, mo, 1)), end = new Date(Date.UTC(y, mo + 1, 1));
  return { key: `${y}-${String(mo + 1).padStart(2, "0")}`, start: start.toISOString(), end: end.toISOString(), label: start.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) };
}

const esc = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); const safe = /^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) || safe !== s ? `"${safe.replace(/"/g, '""')}"` : safe; };
export function ledgerCsv(rows: (LedgerRow & { id: number; occurred_at: string; member_id: string | null; payer_id: string | null; source_table: string; source_id: string; note: string | null })[]) {
  const head = ["entry", "date", "type", "member_id", "payer_id", "paid_gbp", "grid_fee_gbp", "member_gbp", "source", "source_id", "note"];
  const gbp = (p: number) => (p / 100).toFixed(2);
  return [head.join(","), ...rows.map((r) => [r.id, r.occurred_at, kindName(r.kind), r.member_id, r.payer_id, gbp(r.gross_pence), gbp(r.fee_pence), gbp(r.net_pence), r.source_table, r.source_id, r.note].map(esc).join(","))].join("\n");
}
