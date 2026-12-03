import { test } from "node:test";
import assert from "node:assert/strict";
import { canCheckIn, parseScan, refusal } from "../../lib/tickets/checkin";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
test("plain code from email / wallet", () => assert.deepEqual(parseScan("  abc-123  "), { ticketId: null, qrCode: "abc-123" }));
test("in-app QR", () => assert.deepEqual(parseScan(`GRID-TICKET:${ID}:secret-code`), { ticketId: ID, qrCode: "secret-code" }));
test("bad in-app QR", () => { assert.equal(parseScan("GRID-TICKET:nope:x"), null); assert.equal(parseScan(""), null); assert.equal(parseScan(42), null); assert.equal(parseScan("x".repeat(201)), null); });
test("refusals", () => {
  assert.equal(refusal("valid", null), null);
  assert.equal(refusal("used", null), "Already checked in");
  assert.equal(refusal("valid", "2026-01-01T00:00:00Z"), "Already checked in");
  assert.match(refusal("returned", null)!, /returned/);
  assert.match(refusal("resold", null)!, /resold/);
  assert.match(refusal("refunded", null)!, /refunded/);
  assert.match(refusal("cancelled", null)!, /cancelled/);
});
test("who can check in", () => {
  assert.equal(canCheckIn("a", "a", false), true);
  assert.equal(canCheckIn("a", "b", false), false);
  assert.equal(canCheckIn("a", null, false), false);
  assert.equal(canCheckIn("a", "b", true), true);
});
