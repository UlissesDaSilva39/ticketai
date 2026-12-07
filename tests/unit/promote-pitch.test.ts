import { test } from "node:test";
import assert from "node:assert/strict";
import { pricePitch } from "../../lib/promote/pitch";

test("pitch: no discount for 1-4 reviewers without Premium", () => {
  const p = pricePitch([300, 500], false);
  assert.equal(p.total, 800); assert.equal(p.saved, 0);
  assert.deepEqual(p.items.map((i) => i.earn), [150, 250]);
});
test("pitch: 10% off for 5+ reviewers, reviewers still earn 50% of their own price", () => {
  const p = pricePitch([200, 200, 200, 200, 200], false);
  assert.equal(p.total, 900); assert.ok(p.bundle);
  assert.ok(p.items.every((i) => i.earn === 100 && i.pay === 180));
});
test("pitch: Premium and bundle stack, GRID never pays out more than it takes", () => {
  const p = pricePitch([199, 199, 199, 199, 199, 5000], true);
  for (const i of p.items) assert.ok(i.pay > i.earn, `${i.pay} > ${i.earn}`);
  assert.equal(p.notes.length, 2);
});
