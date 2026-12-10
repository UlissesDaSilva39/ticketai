import { test } from "node:test";
import assert from "node:assert/strict";
import { REASONS, addWorkingDays, caseRef, checkPartial, checkReport, isOpen, nextUp, outcomeText, ownPhoto, parseCaseRef, sellerDue, timeLeft, trackerStep } from "../../lib/problems/core";

const U = "11111111-1111-1111-1111-111111111111";

test("problems: case numbers", () => {
  assert.equal(caseRef(10234), "GRID-10234");
  assert.equal(parseCaseRef("GRID-10234"), 10234);
  assert.equal(parseCaseRef("grid-10234"), 10234);
  assert.equal(parseCaseRef("10234"), 10234);
  assert.equal(parseCaseRef("GRID-12"), null);
  assert.equal(parseCaseRef("../etc"), null);
});

test("problems: the seller has 24 hours", () => {
  const t0 = Date.parse("2026-12-08T10:12:00Z");
  assert.equal(sellerDue(t0), "2026-12-09T10:12:00.000Z");
  assert.deepEqual(timeLeft("2026-12-09T10:12:00.000Z", t0 + 3 * 3600_000), { text: "21h left", overdue: false, ms: 21 * 3600_000 });
  assert.equal(timeLeft("2026-12-09T10:12:00.000Z", t0 + 26 * 3600_000)!.text, "2h overdue");
  assert.equal(timeLeft("2026-12-09T10:12:00.000Z", t0 + 24 * 3600_000 - 30 * 60_000)!.text, "30 min left");
});

test("problems: GRID decides within 2 working days (weekends skipped)", () => {
  const fri = Date.parse("2026-12-11T12:00:00Z");
  assert.equal(new Date(addWorkingDays(fri, 2)).toISOString().slice(0, 10), "2026-12-15"); // Tue
  const mon = Date.parse("2026-12-07T12:00:00Z");
  assert.equal(new Date(addWorkingDays(mon, 2)).toISOString().slice(0, 10), "2026-12-09");
});

test("problems: report checks", () => {
  assert.equal(checkReport({ reason: "not_as_described", details: "The jog wheel is cracked." }, "gear"), null);
  assert.match(checkReport({ reason: "nope", details: "long enough text" }, "gear") ?? "", /Choose/);
  assert.match(checkReport({ reason: "damaged", details: "long enough text" }, "service") ?? "", /Choose/); // not for services
  assert.match(checkReport({ reason: "other", details: "short" }, "gear") ?? "", /at least 10/);
  assert.match(checkReport({ reason: "other", details: "long enough text", photos: [1, 2, 3, 4, 5, 6, 7] }, "gear") ?? "", /up to 6/);
  assert.ok(REASONS.every((r) => r.kinds.length > 0));
});

test("problems: evidence must be in the uploader's own folder", () => {
  assert.equal(ownPhoto(`${U}/0f8fad5b-d9cb-469f-a165-70867728950e.jpg`, U), true);
  assert.equal(ownPhoto(`22222222-2222-2222-2222-222222222222/0f8fad5b-d9cb-469f-a165-70867728950e.jpg`, U), false);
  assert.equal(ownPhoto(`${U}/../x.jpg`, U), false);
  assert.equal(ownPhoto(`${U}/0f8fad5b-d9cb-469f-a165-70867728950e.exe`, U), false);
});

test("problems: partial refunds", () => {
  assert.equal(checkPartial(25000, 175000), null);
  assert.match(checkPartial(50, 1000) ?? "", /at least £1/);
  assert.match(checkPartial(1000, 1000) ?? "", /full amount/);
  assert.match(checkPartial(12.5, 1000) ?? "", /at least £1/);
});

test("problems: tracker, who's next and outcome wording", () => {
  assert.equal(trackerStep({ status: "awaiting_seller" }), 1);
  assert.equal(trackerStep({ status: "under_review" }), 2);
  assert.equal(trackerStep({ status: "resolved" }), 3);
  assert.equal(isOpen("awaiting_buyer"), true);
  assert.equal(isOpen("closed"), false);
  const now = Date.parse("2026-12-08T13:12:00Z");
  const c = { status: "awaiting_seller", seller_due_at: "2026-12-09T10:12:00.000Z", buyer_due_at: null };
  assert.deepEqual(nextUp(c, "buyer", "Tom", "Amara", now), { text: "Waiting for Tom · 21h left", urgent: false });
  assert.deepEqual(nextUp(c, "seller", "Tom", "Amara", now), { text: "Your reply needed · 21h left", urgent: true });
  assert.equal(outcomeText({ outcome: "refund_full", outcome_pence: 175000 }), "Refunded in full (£1750.00)");
  assert.equal(outcomeText({ outcome: "refund_partial", outcome_pence: 25000 }), "Partly refunded (£250.00)");
  assert.equal(outcomeText({ outcome: "release" }), "Payment released to the seller");
});
