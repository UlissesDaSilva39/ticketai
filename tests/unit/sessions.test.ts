import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_FORMATS, TIPS, cleanQuestion, defaultSessionPost, isSessionFormat, rankQuestions, sessionFormatLabel, sessionWhen } from "../../lib/live/sessions";
import { GIFTS, isLiveCategory } from "../../lib/live/catalog";

test("formats map to real live categories", () => {
  for (const f of SESSION_FORMATS) assert.ok(isLiveCategory(f.category), f.id);
  assert.equal(isSessionFormat("masterclass"), true);
  assert.equal(isSessionFormat("dj-set"), false);
  assert.equal(sessionFormatLabel("anr"), "A&R listening");
  assert.equal(sessionFormatLabel(null), null);
});

test("every tip is an existing gift at 1 coin = 1p", () => {
  for (const t of TIPS) {
    const g = GIFTS.find((x) => x.id === t.giftId);
    assert.ok(g, t.giftId);
    assert.equal(g!.coins, t.coins);
    assert.equal(t.coins, t.pounds * 100);
  }
});

test("questions are tidied and length-checked", () => {
  assert.equal(cleanQuestion("  How   loud\nshould it be? "), "How loud should it be?");
  assert.equal(cleanQuestion("hi"), null);
  assert.equal(cleanQuestion(undefined), null);
  assert.equal(cleanQuestion("x".repeat(400))!.length, 280);
});

test("open questions first, most votes first, then oldest", () => {
  const r = rankQuestions([
    { id: "a", votes: 3, answered: true, at: "2026-01-01T10:00:00Z" },
    { id: "b", votes: 1, answered: false, at: "2026-01-01T10:00:00Z" },
    { id: "c", votes: 5, answered: false, at: "2026-01-01T10:05:00Z" },
    { id: "d", votes: 1, answered: false, at: "2026-01-01T09:00:00Z" },
  ]);
  assert.deepEqual(r.map((q) => q.id), ["c", "d", "b", "a"]);
});

test("when: today / tomorrow / weekday in UK time", () => {
  const now = Date.parse("2026-12-04T09:00:00Z");
  assert.equal(sessionWhen("2026-12-04T18:00:00Z", now), "Today 18:00");
  assert.equal(sessionWhen("2026-12-05T18:00:00Z", now), "Tomorrow 18:00");
  assert.match(sessionWhen("2026-12-08T18:00:00Z", now)!, /^Tue 8 Dec 18:00$/);
  assert.equal(sessionWhen(null), null);
  assert.equal(sessionWhen("nope"), null);
});

test("default feed post", () => {
  assert.match(defaultSessionPost("masterclass", "Vocal mixing", "Tomorrow 18:00"), /^New masterclass tomorrow 18:00: Vocal mixing\./);
  assert.match(defaultSessionPost("qa", "Ask me anything", "Tue 8 Dec 18:00"), /on Tue 8 Dec 18:00/);
  assert.match(defaultSessionPost("anr", "Demo day", "Today 14:00"), /^New A&R listening session today 14:00: Demo day/);
  assert.equal(defaultSessionPost("anr", "Demo day", null), "I'm live now: Demo day. Come and ask your questions.");
});

test("guests can browse the Sessions hub but not host", async () => {
  const { isPublicPath } = await import("../../lib/access");
  assert.ok(isPublicPath("/sessions"));
  assert.ok(!isPublicPath("/sessions/new"));
});
