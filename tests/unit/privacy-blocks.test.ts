import { test } from "node:test";
import assert from "node:assert/strict";
import { notInList, isBlockedError, UUID } from "../../lib/privacy/blocks";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";

test("notInList only lets real ids through (no filter injection)", () => {
  assert.equal(notInList([A, B]), `(${A},${B})`);
  assert.equal(notInList([A, "x),author_id.eq.y", ""]), `(${A})`);
});

test("isBlockedError spots the database's block refusal", () => {
  assert.equal(isBlockedError({ message: "GRID_BLOCKED" }), true);
  assert.equal(isBlockedError({ message: "duplicate key" }), false);
  assert.equal(isBlockedError(null), false);
});

test("UUID check", () => {
  assert.ok(UUID.test(A));
  assert.ok(!UUID.test("not-a-uuid"));
});
