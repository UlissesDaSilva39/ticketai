import { test } from "node:test";
import assert from "node:assert/strict";
import { audible, checkPosition, cleanWanted, isPartType, secondsPerBar, toBarBeat, toSeconds } from "../../lib/compose/core";

test("compose: bar maths at 120 BPM in 4/4", () => {
  assert.equal(secondsPerBar(120, 4), 2);
  assert.deepEqual(toBarBeat(0, 120, 4), { bar: 1, beat: 1 });
  assert.deepEqual(toBarBeat(0.5, 120, 4), { bar: 1, beat: 2 });
  assert.deepEqual(toBarBeat(2, 120, 4), { bar: 2, beat: 1 });
  assert.deepEqual(toBarBeat(33.2, 120, 4), { bar: 17, beat: 3 });
  assert.equal(toSeconds(17, 3, 120, 4), 33);
  assert.equal(toSeconds(1, 1, 120, 4), 0);
});

test("compose: bar maths in 3/4 and round trips", () => {
  assert.equal(secondsPerBar(90, 3), 2);
  for (const [bar, beat] of [[1, 1], [5, 3], [64, 2]]) {
    const s = toSeconds(bar, beat, 97, 3);
    assert.deepEqual(toBarBeat(s, 97, 3), { bar, beat });
  }
});

test("compose: note positions are checked", () => {
  assert.equal(checkPosition(16, 3, 4), null);
  assert.ok(checkPosition(0, 1, 4));
  assert.ok(checkPosition(4, 5, 4));
  assert.ok(checkPosition(1.5, 1, 4));
  assert.ok(checkPosition("3", 1, 4));
});

test("compose: wanted parts and part types are cleaned", () => {
  assert.deepEqual(cleanWanted(["drums", "drums", "bass", "full_mix", "nope", 3]), ["drums", "bass"]);
  assert.deepEqual(cleanWanted("drums"), []);
  assert.ok(isPartType("melody"));
  assert.ok(!isPartType("piano"));
});

test("compose: mute and solo", () => {
  const ids = ["a", "b", "c"];
  assert.deepEqual([...audible(ids, new Set(["b"]), new Set())], ["a", "c"]);
  assert.deepEqual([...audible(ids, new Set(["a"]), new Set(["a", "c"]))], ["a", "c"]);
});
