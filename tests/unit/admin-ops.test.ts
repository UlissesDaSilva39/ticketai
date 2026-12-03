import { test } from "node:test";
import assert from "node:assert/strict";
import { checkReport, targetHref } from "../../lib/reports/catalog";
import { dailyCounts, mrrEstimate } from "../../lib/admin/metrics";

test("reports: valid input passes, bad input is refused", () => {
  const ok = checkReport({ targetType: "post", targetId: "11111111-1111-1111-1111-111111111111", reason: "spam" });
  assert.ok(!("error" in ok));
  assert.ok("error" in checkReport({ targetType: "user", targetId: "x", reason: "spam" }));
  assert.ok("error" in checkReport({ targetType: "post", targetId: "a,b)or(", reason: "spam" }));
  assert.ok("error" in checkReport({ targetType: "post", targetId: "abc", reason: "made-up" }));
  assert.ok("error" in checkReport({ targetType: "post", targetId: "abc", reason: "other", details: "" }));
  assert.equal(targetHref("gear", "abc"), "/marketplace/gear/abc");
  assert.equal(targetHref("profile", "abc", { username: "maya" }), "/u/maya");
});

test("dashboard: daily sign-ups and plan income estimate", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  const d = dailyCounts(["2026-12-03T01:00:00Z", "2026-12-03T09:00:00Z", "2026-12-01T10:00:00Z", "2026-10-01T00:00:00Z"], 3, now);
  assert.deepEqual(d.map((x) => x.n), [1, 0, 2]);
  assert.equal(mrrEstimate(2, 1), 2 * 500 + 1500);
});
