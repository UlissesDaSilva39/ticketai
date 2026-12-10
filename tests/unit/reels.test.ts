import { test } from "node:test";
import assert from "node:assert/strict";
import { checkReel, isReelTab, MAX_REEL_SECONDS, orderReels, shortCount, VIEWER_KEY } from "../../lib/reels/core";
import { isPublicPath } from "../../lib/access";

test("reels: formats view and like counts", () => {
  assert.equal(shortCount(0), "0");
  assert.equal(shortCount(860), "860");
  assert.equal(shortCount(1200), "1.2k");
  assert.equal(shortCount(1000), "1k");
  assert.equal(shortCount(34_500), "35k");
  assert.equal(shortCount(3_400_000), "3.4M");
  assert.equal(shortCount(-5), "0");
  assert.equal(shortCount(Number.NaN), "0");
});

test("reels: only accepts known tabs", () => {
  assert.equal(isReelTab("foryou"), true);
  assert.equal(isReelTab("shop"), true);
  assert.equal(isReelTab("following"), true);
  assert.equal(isReelTab("admin"), false);
  assert.equal(isReelTab(undefined), false);
});

test("reels: puts boosted reels first without repeating them", () => {
  const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const out = orderReels(rows, [{ id: "c" }]);
  assert.deepEqual(out.map((r) => r.id), ["c", "a", "b"]);
  assert.equal(out[0].boosted, true);
  assert.equal(out[1].boosted, undefined);
  assert.deepEqual(orderReels(rows, []).map((r) => r.id), ["a", "b", "c"]);
});

test("reels: allows reels up to 90 seconds", () => {
  assert.equal(MAX_REEL_SECONDS, 90);
  assert.equal(checkReel({ seconds: 24, caption: "hi" }), null);
  assert.equal(checkReel({ seconds: 90.3, caption: "" }), null);
  assert.match(checkReel({ seconds: 91, caption: "" }) ?? "", /90 seconds/);
  assert.equal(checkReel({ seconds: null, caption: "" }), null);
  assert.match(checkReel({ seconds: 10, caption: "x".repeat(2001) }) ?? "", /2,000/);
});

test("reels: only accepts safe viewer keys", () => {
  assert.equal(VIEWER_KEY.test("v-3f1c2a9e-1111-4b4b-9c9c-123456789abc"), true);
  assert.equal(VIEWER_KEY.test("short"), false);
  assert.equal(VIEWER_KEY.test("bad key; drop"), false);
});

test("reels: lets visitors watch reels but not post them", () => {
  assert.equal(isPublicPath("/reels"), true);
  assert.equal(isPublicPath("/reels/new"), false);
});
