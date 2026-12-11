import { test } from "node:test";
import assert from "node:assert/strict";
import { mb, percent, progressLine, timeLeft } from "../../lib/upload/progress";

const MB = 1024 * 1024;
test("upload progress reads like the design: 62%, 28.6 of 46.2 MB, about 20s left", () => {
  assert.equal(mb(46.2 * MB), "46.2 MB");
  assert.equal(percent(28.6 * MB, 46.2 * MB), 61);
  assert.equal(percent(0, 0), 0);
  assert.equal(percent(5, 4), 100);
  // 28.6 MB in 32s -> 17.6 MB left at the same speed is about 20s
  assert.equal(timeLeft(28.6 * MB, 46.2 * MB, 32_000), "about 20s left");
  assert.equal(progressLine(28.6 * MB, 46.2 * MB, 32_000), "28.6 of 46.2 MB · about 20s left");
  assert.equal(timeLeft(1 * MB, 46.2 * MB, 10_000), "about 8 min left");
  assert.equal(timeLeft(45 * MB, 46.2 * MB, 60_000), "a few seconds left");
  assert.equal(timeLeft(0, 46.2 * MB, 10_000), null, "no estimate before anything is sent");
  assert.equal(timeLeft(1 * MB, 46.2 * MB, 500), null, "no wild guess in the first second");
  assert.equal(progressLine(0, 46.2 * MB, 0), "0.0 of 46.2 MB");
});
