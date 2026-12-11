import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, budgetUse, canDecide, gbp, isSpendKind, limitFor, needsApproval, nextStatus, parsePounds, spendCsv, tileStat, wouldGoOver } from "../../lib/orgs/spend";
import { ACTIVITY } from "../../lib/orgs/core";
import { BIZ_EXPLORE, BIZ_MY_APPS, BIZ_SALES, BIZ_TALENT } from "../../lib/nav/business";

const S = { ...DEFAULT_SETTINGS, default_limit_pence: 30000 };

test("owners and admins never need approval", () => {
  assert.equal(needsApproval("owner", "booking", 9_999_900, 0, S), false);
  assert.equal(needsApproval("admin", "ad", 5000, 0, S), false);
});

test("members ask when over their limit, not at or under it", () => {
  assert.equal(needsApproval("member", "booking", 30000, 30000, S), false);
  assert.equal(needsApproval("member", "booking", 30001, 30000, S), true);
  assert.equal(needsApproval("member", "booking", 1, 0, S), true);
  assert.equal(needsApproval("member", "booking", 1_000_000, null, S), false);
});

test("ads need approval when the team says so, whatever the limit", () => {
  assert.equal(needsApproval("member", "ad", 100, null, S), true);
  assert.equal(needsApproval("member", "ad", 100, null, { ...S, ads_need_approval: false }), false);
});

test("limitFor: own row wins (null = no limit), else the team default", () => {
  assert.equal(limitFor(5000, true, S), 5000);
  assert.equal(limitFor(null, true, S), null);
  assert.equal(limitFor(undefined, false, S), 30000);
});

test("canDecide: admins and owners, never their own request", () => {
  assert.equal(canDecide("admin", "a", "b"), true);
  assert.equal(canDecide("owner", "a", "a"), false);
  assert.equal(canDecide("member", "a", "b"), false);
  assert.equal(canDecide("viewer", "a", "b"), false);
});

test("nextStatus: only waiting requests change", () => {
  assert.equal(nextStatus("waiting", "approve"), "approved");
  assert.equal(nextStatus("waiting", "decline"), "declined");
  assert.equal(nextStatus("waiting", "cancel"), "cancelled");
  assert.equal(nextStatus("approved", "decline"), null);
  assert.equal(nextStatus("declined", "approve"), null);
});

test("parsePounds accepts friendly amounts and rejects nonsense", () => {
  assert.equal(parsePounds("420"), 42000);
  assert.equal(parsePounds("£1,200.50"), 120050);
  assert.equal(parsePounds(12.5), 1250);
  for (const bad of ["", "0", "-5", "abc", "1.234", "2000000", 0, -1, NaN, null]) assert.equal(parsePounds(bad), null, String(bad));
});

test("gbp formats whole pounds without decimals", () => {
  assert.equal(gbp(42000), "£420");
  assert.equal(gbp(120050), "£1,200.50");
});

test("budgetUse counts only this month's approved spend", () => {
  const now = new Date("2027-03-15T12:00:00Z");
  const rows = [
    { amount_pence: 10000, decided_at: "2027-03-02T10:00:00Z", created_at: "2027-03-01T10:00:00Z" },
    { amount_pence: 5000, decided_at: null, created_at: "2027-03-10T10:00:00Z" },
    { amount_pence: 99999, decided_at: "2027-02-27T10:00:00Z", created_at: "2027-02-20T10:00:00Z" },
    { amount_pence: 7000, decided_at: "2027-03-01T00:00:00Z", created_at: "2027-02-28T22:00:00Z" },
  ];
  const u = budgetUse(rows, 20000, now);
  assert.equal(u.spent, 22000);
  assert.equal(u.left, -2000);
  assert.equal(u.over, true);
  assert.equal(u.pct, 100);
  const none = budgetUse(rows, null, now);
  assert.equal(none.left, null);
  assert.equal(none.pct, null);
  assert.equal(none.over, false);
});

test("wouldGoOver", () => {
  assert.equal(wouldGoOver(15000, 5000, 20000), false);
  assert.equal(wouldGoOver(15000, 5001, 20000), true);
  assert.equal(wouldGoOver(15000, 5001, null), false);
});

test("spendCsv: header, auto-approved wording and formula-safe cells", () => {
  const csv = spendCsv([
    { created_at: "2027-03-02T10:00:00Z", kind: "booking", title: "=HYPERLINK(\"x\")", amount_pence: 42000, status: "approved", requester: "Jade", decided_by: "Sam", decided_at: "2027-03-03T10:00:00Z", auto_approved: false },
    { created_at: "2027-03-04T10:00:00Z", kind: "ad", title: "Friday, techno", amount_pence: 3500, status: "approved", requester: "Tom", decided_by: "Tom", decided_at: "2027-03-04T10:00:00Z", auto_approved: true },
  ]);
  const lines = csv.trim().split("\n");
  assert.equal(lines[0], "Date,Type,What,Amount (GBP),Status,Asked by,Decided by,Decided on");
  assert.equal(lines[1], `2027-03-02,Booking an artist,"'=HYPERLINK(""x"")",420.00,approved,Jade,Sam,2027-03-03`);
  assert.equal(lines[2], `2027-03-04,Ad or boost,"Friday, techno",35.00,approved (within limit),Tom,,2027-03-04`);
});

test("isSpendKind and tileStat", () => {
  assert.equal(isSpendKind("booking"), true);
  assert.equal(isSpendKind("yacht"), false);
  assert.equal(tileStat("sell", 3), "3 orders to send");
  assert.equal(tileStat("sell", 1), "1 order to send");
  assert.equal(tileStat("hire", 0), "Post one for free");
  assert.equal(tileStat("ads", null), null);
});

test("every spending action has activity wording", () => {
  for (const a of ["spend.request", "spend.auto", "spend.approve", "spend.decline", "spend.cancel", "limit.set", "settings.update", "spend.export"]) assert.ok(ACTIVITY[a], a);
});

test("For Business menu: keeps the original links and every link is internal", () => {
  const all = [...BIZ_MY_APPS, ...BIZ_TALENT, ...BIZ_SALES, ...BIZ_EXPLORE];
  for (const h of ["/workspace", "/epk", "/calendar"]) assert.ok(all.some((l) => l.href === h), h);
  assert.ok(all.some((l) => l.href.startsWith("/business")));
  assert.ok(all.every((l) => l.href.startsWith("/")));
  assert.equal(new Set(all.map((l) => l.id)).size, all.length);
  assert.ok(BIZ_EXPLORE.some((l) => l.href === "/business/admin"));
});
