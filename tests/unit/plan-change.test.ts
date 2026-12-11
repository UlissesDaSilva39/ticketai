import { test } from "node:test";
import assert from "node:assert/strict";
import { changeKind, confirmCopy, scheduledText, type Preview } from "../../lib/billing/plan-change";

test("changeKind: trial, upgrade, downgrade, same", () => {
  assert.equal(changeKind("premium", "pro", true), "trial_switch");
  assert.equal(changeKind("pro", "premium", true), "trial_switch");
  assert.equal(changeKind("pro", "premium", false), "upgrade_now");
  assert.equal(changeKind("premium", "pro", false), "downgrade_at_end");
  assert.equal(changeKind("pro", "pro", false), "same");
});

const base: Preview = { kind: "trial_switch", from: "premium", to: "pro", interval: "month", pricePence: 500, amountNowPence: null, at: "2026-12-23T10:00:00Z", scheduled: null };

test("trial: nothing today, price from the trial end", () => {
  const c = confirmCopy(base);
  assert.equal(c.title, "Switch to Pro?");
  assert.deepEqual(c.lines, ["Your free trial carries on until 23 Dec 2026. Nothing is charged today.", "From 23 Dec 2026: £5 a month on your saved card, unless you cancel before then."]);
  assert.equal(c.button, "Yes, switch");
});

test("upgrade: exact amount today, price from the next billing date", () => {
  const c = confirmCopy({ ...base, kind: "upgrade_now", from: "pro", to: "premium", pricePence: 1500, amountNowPence: 667, at: "2026-12-31T10:00:00Z" });
  assert.equal(c.title, "Upgrade to Premium?");
  assert.equal(c.lines[0], "£6.67 today on your saved card: the difference for the rest of this billing period.");
  assert.equal(c.lines[1], "Premium starts straight away. From 31 Dec 2026: £15 a month.");
  assert.equal(c.button, "Pay £6.67 and upgrade");
  assert.equal(confirmCopy({ ...base, kind: "upgrade_now", from: "pro", to: "premium", pricePence: 1500, amountNowPence: 0 }).button, "Upgrade to Premium");
});

test("downgrade: keep what you paid for until the date", () => {
  const c = confirmCopy({ ...base, kind: "downgrade_at_end", interval: "year", pricePence: 5000, at: "2027-03-01T10:00:00Z" });
  assert.equal(c.title, "Move to Pro on 1 Mar 2027?");
  assert.equal(c.lines[0], "You keep Premium until 1 Mar 2027; you've already paid for it.");
  assert.equal(c.lines[1], "From 1 Mar 2027: £50 a year. You can change your mind before then.");
  assert.equal(c.button, "Switch on 1 Mar 2027");
});

test("scheduled text", () => {
  assert.equal(scheduledText({ plan: "pro", at: "2026-12-31T10:00:00Z" }), "You're moving to Pro on 31 Dec 2026.");
});
