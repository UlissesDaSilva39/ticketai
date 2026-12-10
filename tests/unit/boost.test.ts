import { test } from "node:test";
import assert from "node:assert/strict";
import { perDay, planAllowed, plansFor, suggest, timesUsual, unusedDaysRefund } from "../../lib/promote/boost-core";
import { PROMO_PLANS } from "../../lib/promote/catalog";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const h = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();

test("prices: honest cost per day", () => {
  assert.deepEqual(PROMO_PLANS.map(perDay), ["£2.99 a day", "£2.33 a day", "£1.86 a day"]);
});

test("lives can only be boosted for 24 hours", () => {
  assert.deepEqual(plansFor("live").map((p) => p.id), ["1d"]);
  assert.equal(planAllowed("live", "3d"), false);
  assert.equal(planAllowed("post", "7d"), true);
});

test("refund: whole unused days at the plan's day rate", () => {
  const b = { amount_pence: 699, plan: "3d", starts_at: "2026-12-10T00:00:00Z", ends_at: "2026-12-13T00:00:00Z" };
  assert.equal(unusedDaysRefund(b, new Date("2026-12-10T20:00:00Z")), 466); // 2 days left
  assert.equal(unusedDaysRefund(b, new Date("2026-12-12T01:00:00Z")), 0); // under a day left
  assert.equal(unusedDaysRefund({ ...b, amount_pence: 1299, plan: "7d", ends_at: "2026-12-17T00:00:00Z" }, new Date("2026-12-10T00:00:01Z")), 1113); // 6 days
  assert.equal(unusedDaysRefund({ ...b, amount_pence: 299, plan: "1d", ends_at: "2026-12-11T00:00:00Z" }, new Date("2026-12-10T01:00:00Z")), 0);
  assert.equal(unusedDaysRefund({ ...b, starts_at: null }, new Date()), 0);
});

test("results: 'N× usual' only when it's genuinely better", () => {
  assert.equal(timesUsual(12, 3), "4.0× usual");
  assert.equal(timesUsual(3, 3), null);
  assert.equal(timesUsual(5, 0), null);
  assert.equal(timesUsual(40, 2), "20× usual");
});

test("suggestions: live first, a post doing well, a new listing with no sale, then profile", () => {
  const s = suggest(
    [
      { kind: "profile", id: "me", title: "Your profile" },
      { kind: "listing", id: "L", title: "Sample pack", createdAt: h(30), sales: 0 },
      { kind: "post", id: "P", title: "New mix out Friday", createdAt: h(2), likes: 8, usualLikes: 3 },
      { kind: "live", id: "V", title: "MR DJ", live: true },
    ],
    NOW
  );
  assert.deepEqual(s.map((x) => x.id), ["V", "P", "L"]);
  assert.match(s[1].reason, /Posted 2h ago · 2× your usual likes already/);
  assert.match(s[2].reason, /Listed yesterday · no sale yet/);
  // Already boosted items, old posts and listings that sold are left out.
  const none = suggest([{ kind: "live", id: "V", title: "x", live: true, promoted: true }, { kind: "post", id: "Q", title: "old", createdAt: h(100), likes: 50, usualLikes: 1 }, { kind: "listing", id: "S", title: "sold", createdAt: h(5), sales: 2 }], NOW);
  assert.deepEqual(none, []);
  assert.equal(suggest([{ kind: "profile", id: "me", title: "Your profile" }], NOW)[0].reason.startsWith("First in People to follow"), true);
});
