import { test } from "node:test";
import assert from "node:assert/strict";
import { ledgerCsv, ledgerTotals, monthRange, kindName } from "../../lib/ledger/catalog";

test("ledger totals: refunds reduce money in, payouts counted separately", () => {
  const t = ledgerTotals([
    { kind: "gear_sale", gross_pence: 120000, fee_pence: 7200, net_pence: 112800 },
    { kind: "marketplace_sale", gross_pence: 1900, fee_pence: 190, net_pence: 1710 },
    { kind: "sale_refund", gross_pence: -1900, fee_pence: -190, net_pence: -1710 },
    { kind: "payout", gross_pence: 0, fee_pence: 0, net_pence: -5000 },
  ]);
  assert.equal(t.moneyIn, 120000);
  assert.equal(t.fees, 7200);
  assert.equal(t.earned, 112800);
  assert.equal(t.payouts, 5000);
  assert.equal(t.byKind[0].kind, "gear_sale");
});

test("month range and names", () => {
  const m = monthRange("2026-12");
  assert.equal(m.start, "2026-12-01T00:00:00.000Z");
  assert.equal(m.end, "2027-01-01T00:00:00.000Z");
  assert.equal(monthRange("nonsense", new Date("2026-03-15T00:00:00Z")).key, "2026-03");
  assert.equal(kindName("payout"), "Withdrawal paid");
});

test("ledger CSV: pounds, negatives kept as numbers, formulas neutralised", () => {
  const csv = ledgerCsv([{ id: 1, occurred_at: "2026-12-01T00:00:00Z", kind: "sale_refund", member_id: null, payer_id: null, gross_pence: -1900, fee_pence: -190, net_pence: -1710, source_table: "marketplace_orders", source_id: "x", note: "=cmd()" }]);
  const line = csv.split("\n")[1];
  assert.ok(line.includes(",-19.00,-1.90,-17.10,"));
  assert.ok(line.endsWith(`"'=cmd()"`));
});
