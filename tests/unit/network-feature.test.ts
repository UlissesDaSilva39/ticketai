import { test } from "node:test";
import assert from "node:assert/strict";
import { FEATURE_PLANS, featurePlan, featuredUntil } from "../../lib/opportunities/feature";

test("feature: plans and prices", () => {
  assert.deepEqual(FEATURE_PLANS.map((p) => [p.id, p.days, p.pence]), [["7d", 7, 999], ["14d", 14, 1699], ["30d", 30, 2999]]);
  assert.equal(featurePlan("14d")?.days, 14);
  assert.equal(featurePlan("1y"), undefined);
});

test("feature: starts now, or extends a feature that's still running", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  assert.equal(featuredUntil(null, 7, now), "2026-12-17T12:00:00.000Z");
  assert.equal(featuredUntil("2026-12-01T00:00:00Z", 7, now), "2026-12-17T12:00:00.000Z", "expired feature starts again from now");
  assert.equal(featuredUntil("2026-12-15T12:00:00Z", 7, now), "2026-12-22T12:00:00.000Z", "running feature is extended");
});
