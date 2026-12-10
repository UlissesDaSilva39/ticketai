import { test } from "node:test";
import assert from "node:assert/strict";
import { birthdaySoon, composeMessage, heading, parseCelebration, pickMoments, reason, targetHref, validBirthday, type Moment } from "../../lib/messages/celebrate";

const ID = "11111111-2222-4333-8444-555555555555";

test("celebrate: message round-trips into a card", () => {
  const body = composeMessage({ origin: "https://grid.example/", style: "fire", kind: "track", refId: ID, title: "Golden Hour", note: "Can't stop playing it.", tipPence: 300 });
  assert.equal(body, `🔥 Congrats on your new track “Golden Hour”!\nCan't stop playing it.\n🎁 Sent with a £3 tip\nhttps://grid.example/celebrate/fire/track/${ID}`);
  assert.deepEqual(parseCelebration(body), { style: "fire", kind: "track", refId: ID, heading: "Congrats on your new track “Golden Hour”!", note: "Can't stop playing it.", tip: "Sent with a £3 tip" });
});

test("celebrate: ordinary messages are not cards", () => {
  assert.equal(parseCelebration("See you at /celebrate tonight"), null);
  assert.equal(parseCelebration(`/celebrate/hack/track/${ID}`), null);
});

test("celebrate: headings per moment", () => {
  assert.equal(heading("birthday", "birthday", null), "🎂 Happy birthday!");
  assert.equal(heading("gig", "congrats", "Live at Jazz Café"), "🎉 Good luck with your gig “Live at Jazz Café”!");
  assert.equal(heading("licence", "proud", "Lagos"), "🙌 Congrats on “Lagos” going up for licensing!");
  assert.equal(targetHref("gig", ID), `/events/${ID}`);
  assert.equal(targetHref("birthday", ID, "mayao"), "/u/mayao");
});

test("celebrate: birthdays are real dates, today or tomorrow (UK)", () => {
  assert.equal(validBirthday(2, 29), true);
  assert.equal(validBirthday(2, 30), false);
  assert.equal(validBirthday(13, 1), false);
  const now = new Date("2026-12-10T12:00:00Z");
  assert.ok(birthdaySoon(12, 10, now));
  assert.ok(birthdaySoon(12, 11, now));
  assert.equal(birthdaySoon(12, 12, now), null);
  assert.ok(birthdaySoon(2, 29, new Date("2027-02-28T12:00:00Z")), "29 Feb celebrated on 28 Feb in a normal year");
  assert.equal(reason("birthday", birthdaySoon(12, 10, now)!, now), "Birthday today");
});

test("celebrate: one moment per person, birthdays first", () => {
  const m = (userId: string, kind: Moment["kind"], when: string): Moment => ({ userId, name: userId, username: null, avatar: null, kind, refId: ID, title: null, when, label: "" });
  const out = pickMoments([m("a", "licence", "2026-12-09"), m("a", "track", "2026-12-08"), m("b", "birthday", "2026-12-10"), m("c", "gig", "2026-12-12")]);
  assert.deepEqual(out.map((x) => `${x.userId}:${x.kind}`), ["b:birthday", "a:track", "c:gig"]);
});
