import { test } from "node:test";
import assert from "node:assert/strict";
import { allows, categoryOf, isImportant, resolvePrefs, DEFAULT_NOTIFICATION_PREFS } from "../../lib/trust/categories";
import { addMonths, applyChanges, describeChange, earliestStart, fmtValue, lockEndsAt, priceLockUntil, validateChange, valueFor, type TermsChange } from "../../lib/trust/terms-core";
import { refundWindow } from "../../lib/trust/billing-core";

const NOW = new Date("2026-12-10T12:00:00Z");
const change = (o: Partial<TermsChange> = {}): TermsChange => ({
  id: "c1",
  subject: "seller_fee_rate",
  plan: "free",
  old_value: 0.1,
  new_value: 0.12,
  effective_at: "2027-01-10T00:00:00Z",
  summary: "",
  ...o,
});

test("categories: types map to the right switch; unknown types always go through", () => {
  assert.equal(categoryOf("marketplace_sale"), "orders");
  assert.equal(categoryOf("writers"), "orders");
  assert.equal(categoryOf("problem_update"), "problems");
  assert.equal(categoryOf("friend_request"), "social");
  assert.equal(categoryOf("plan_renewal"), "billing");
  assert.equal(categoryOf("something_new"), null);
  assert.ok(allows(DEFAULT_NOTIFICATION_PREFS, "something_new", "email"));
  assert.ok(isImportant("marketplace_sale") && isImportant("writers") && !isImportant("message") && !isImportant("follow"));
});

test("categories: money, disputes and billing stay on in the app, but their email can be turned off", () => {
  const p = resolvePrefs({ orders: { app: false, email: false }, messages: { app: false, email: true }, promo: { app: true } });
  assert.equal(p.orders.app, true);
  assert.equal(p.orders.email, false);
  assert.ok(allows(p, "marketplace_sale", "app"));
  assert.ok(!allows(p, "marketplace_sale", "email"));
  assert.ok(!allows(p, "message", "app"));
  assert.ok(allows(p, "message", "email"));
  assert.equal(p.promo.app, true);
  assert.equal(p.promo.email, false);
});

test("categories: older per-type switches carry over until new settings are saved", () => {
  const p = resolvePrefs(null, { message: false, review_request: false, promo: true, follow: false });
  assert.equal(p.messages.app, false);
  assert.equal(p.reviews.app, false);
  assert.equal(p.promo.app, true);
  assert.equal(p.social.app, true); // only off when all three social switches were off
  assert.equal(resolvePrefs(null, { friend_request: false, friend_accepted: false, follow: false }).social.app, false);
  // Saved values win over the older switches.
  assert.equal(resolvePrefs({ messages: { app: true, email: true } }, { message: false }).messages.app, true);
  // Junk is ignored.
  assert.deepEqual(resolvePrefs({ nope: { app: false }, orders: "x" }), DEFAULT_NOTIFICATION_PREFS);
});

test("terms: a change can't start sooner than 30 days, and must change something", () => {
  const ok = { subject: "seller_fee_rate", plan: "free", newValue: 0.12, effectiveAt: "2027-01-09T00:00:00Z" };
  assert.equal(validateChange(ok, 0.1, NOW), null);
  assert.match(validateChange({ ...ok, effectiveAt: "2027-01-08T00:00:00Z" }, 0.1, NOW) ?? "", /at least 30 days/);
  assert.match(validateChange({ ...ok, newValue: 0.1 }, 0.1, NOW) ?? "", /current value/);
  assert.match(validateChange({ ...ok, newValue: 12 }, 0.1, NOW) ?? "", /between 0 and 0.5/);
  assert.match(validateChange({ ...ok, subject: "nope" }, 0.1, NOW) ?? "", /Pick what/);
  assert.match(validateChange({ ...ok, effectiveAt: "soon" }, 0.1, NOW) ?? "", /start date/);
  assert.equal(validateChange({ subject: "pro_price", plan: null, newValue: 599, effectiveAt: "2027-02-01" }, 500, NOW), null);
  assert.match(validateChange({ subject: "pro_price", plan: null, newValue: 5.99, effectiveAt: "2027-02-01" }, 500, NOW) ?? "", /pence/);
  assert.equal(earliestStart(NOW).toISOString(), "2027-01-09T12:00:00.000Z");
});

test("terms: existing members keep the old value for 12 months after the start; new members get the new one", () => {
  const c = change();
  const before = new Date("2026-06-01T00:00:00Z");
  const after = new Date("2027-02-01T00:00:00Z");
  assert.equal(valueFor(c, before, new Date("2027-01-01T00:00:00Z")), 0.1); // not started yet
  assert.equal(valueFor(c, null, new Date("2027-01-01T00:00:00Z")), 0.1);
  assert.equal(valueFor(c, before, new Date("2027-06-01T00:00:00Z")), 0.1); // locked
  assert.equal(valueFor(c, after, new Date("2027-06-01T00:00:00Z")), 0.12); // joined after the start
  assert.equal(valueFor(c, null, new Date("2027-06-01T00:00:00Z")), 0.12);
  assert.equal(valueFor(c, before, new Date("2028-01-10T00:00:01Z")), 0.12); // lock over
  assert.equal(lockEndsAt(c).toISOString(), "2028-01-10T00:00:00.000Z");
});

test("terms: changes apply only to their plan and fee", () => {
  const f = { seller_fee_rate: 0.1, gear_fee_rate: 0.06, groups_owned: 3 };
  const later = new Date("2027-03-01T00:00:00Z");
  assert.deepEqual(applyChanges(f, "free", [change()], null, later), { ...f, seller_fee_rate: 0.12 });
  assert.deepEqual(applyChanges(f, "premium", [change()], null, later), f);
  assert.deepEqual(applyChanges(f, "free", [change({ cancelled_at: "2026-12-20T00:00:00Z" })], null, later), f);
  assert.deepEqual(applyChanges(f, "free", [change({ subject: "pro_price", old_value: 500, new_value: 600 })], null, later), f);
  assert.deepEqual(applyChanges(f, "free", [change()], new Date("2026-01-01"), later), f);
});

test("terms: price lock date is 12 months from today, or later when a change protects the member", () => {
  assert.equal(priceLockUntil([], null, NOW).toISOString(), "2027-12-10T12:00:00.000Z");
  assert.equal(priceLockUntil([change({ effective_at: "2027-03-01T00:00:00Z" })], new Date("2026-01-01"), NOW).toISOString(), "2028-03-01T00:00:00.000Z");
  assert.equal(priceLockUntil([change({ effective_at: "2027-03-01T00:00:00Z" })], new Date("2027-04-01"), NOW).toISOString(), "2027-12-10T12:00:00.000Z");
  assert.equal(addMonths(new Date("2027-01-31T00:00:00Z"), 1).toISOString(), "2027-02-28T00:00:00.000Z");
});

test("terms: wording", () => {
  assert.equal(describeChange(change()), "the selling fee for Free sellers becomes 12%");
  assert.equal(describeChange(change({ subject: "pro_price", plan: "pro", new_value: 599 })), "the Pro price becomes £5.99 a month");
  assert.equal(fmtValue("gear_fee_rate", 0.065), "6.5%");
});

test("billing: yearly plans can be refunded within 14 days of a payment", () => {
  const paid = Math.floor(new Date("2026-12-01T10:00:00Z").getTime() / 1000);
  const inv = { id: "in_1", status: "paid", amount_paid: 5000, status_transitions: { paid_at: paid } };
  const now = new Date("2026-12-10T12:00:00Z").getTime();
  assert.deepEqual(refundWindow("year", "active", inv, now), { amountPence: 5000, until: "2026-12-15T10:00:00.000Z" });
  assert.equal(refundWindow("month", "active", inv, now), null);
  assert.equal(refundWindow("year", "trialing", inv, now), null);
  assert.equal(refundWindow("year", "active", { ...inv, amount_paid: 0 }, now), null);
  assert.equal(refundWindow("year", "active", { ...inv, status: "open" }, now), null);
  assert.equal(refundWindow("year", "active", inv, new Date("2026-12-15T10:00:01Z").getTime()), null);
});
