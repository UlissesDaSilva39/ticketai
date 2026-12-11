import { test } from "node:test";
import assert from "node:assert/strict";
import { COFFEES, NUDGE_MAX_PER_DAY, coffeeLabel, cups, markShown, markSupported, shouldNudge, type NudgeState } from "../../lib/coffee";
import { TIP_AMOUNTS } from "../../lib/tips";

const DAY = 86_400_000, now = Date.parse("2026-12-11T12:00:00Z");

test("coffee sizes are real tip amounts: £1, £3, £5", () => {
  for (const c of COFFEES) assert.ok(TIP_AMOUNTS.includes(c.coins), `${c.coins} coins must be a valid tip`);
  assert.equal(coffeeLabel(300), "£3");
  assert.equal(cups(500), "☕☕☕");
});

test("the coffee thank-you stays gentle", () => {
  const s0: NudgeState = {};
  assert.equal(shouldNudge(s0, "maya", null, now), false, "never for signed-out visitors");
  assert.equal(shouldNudge(s0, "maya", "maya", now), false, "never on your own posts");
  assert.equal(shouldNudge(s0, "maya", "me", now), true, "first time is fine");
  const s1 = markShown(s0, "maya", now);
  assert.equal(shouldNudge(s1, "maya", "me", now + 3 * DAY), false, "not again for the same creator within a week");
  assert.equal(shouldNudge(s1, "maya", "me", now + 7 * DAY + 1), true, "again after a week");
  // at most 2 a day across creators
  let s = s0;
  for (let i = 0; i < NUDGE_MAX_PER_DAY; i++) s = markShown(s, `c${i}`, now);
  assert.equal(shouldNudge(s, "kofi", "me", now + 1000), false, "daily cap reached");
  assert.equal(shouldNudge(s, "kofi", "me", now + DAY), true, "new day, new allowance");
  // after supporting a creator: not for a month
  const s2 = markSupported(s0, "amara", now);
  assert.equal(shouldNudge(s2, "amara", "me", now + 20 * DAY), false);
  assert.equal(shouldNudge(s2, "amara", "me", now + 31 * DAY), true);
  // "Don't show these"
  assert.equal(shouldNudge({ never: true }, "maya", "me", now), false);
  // keeps memory small
  let big = s0; for (let i = 0; i < 260; i++) big = markShown(big, `u${i}`, now + i);
  assert.equal(Object.keys(big.shown!).length, 200);
});
