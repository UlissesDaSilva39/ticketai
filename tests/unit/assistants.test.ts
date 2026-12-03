import { test } from "node:test";
import assert from "node:assert/strict";
import { ASSISTANTS, cleanInput, findTask, isAssistant } from "../../lib/assistants/tasks";
import { FEATURES } from "../../lib/entitlements/catalog";

test("three assistants, three tasks each", () => {
  assert.deepEqual(Object.keys(ASSISTANTS), ["career", "booking", "marketing"]);
  for (const a of Object.values(ASSISTANTS)) assert.equal(a.tasks.length, 3);
  assert.ok(isAssistant("booking") && !isAssistant("admin"));
  assert.equal(findTask("booking", "nope"), null);
});

test("inputs: only known fields, required checked, selects and usernames cleaned", () => {
  const pitch = findTask("booking", "pitch")!;
  assert.ok("error" in cleanInput(pitch, {}));
  const r = cleanInput(pitch, { venue: "  Fabric  ", to: "@ven ue!", tone: "Sarcastic", extra: "ignore me" });
  assert.ok("input" in r);
  if ("input" in r) {
    assert.equal(r.input.venue, "Fabric");
    assert.equal(r.input.to, "venue");
    assert.equal(r.input.tone, undefined);
    assert.equal(r.input.extra, undefined);
  }
});

test("daily allowance by plan", () => {
  assert.deepEqual(FEATURES.ai_drafts_per_day.values, { free: 5, pro: 40, premium: 150 });
});
