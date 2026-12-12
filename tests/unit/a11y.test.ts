import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_A11Y, cleanA11y } from "../../lib/a11y";

test("accessibility choices are cleaned before use", () => {
  assert.deepEqual(cleanA11y(null), DEFAULT_A11Y);
  assert.deepEqual(cleanA11y({ text: "larger", reduceMotion: true, underlineLinks: true }), { text: "larger", reduceMotion: true, underlineLinks: true });
  assert.deepEqual(cleanA11y({ text: "huge", reduceMotion: "yes" }), DEFAULT_A11Y, "unknown values fall back safely");
});
