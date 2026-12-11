import { test } from "node:test";
import assert from "node:assert/strict";
import { checkNewSheet, needsYou, splitsSummary, statusOf, type SplitSong } from "../../lib/writers/splits-hub";

const NOW = Date.parse("2027-01-10T12:00:00Z");
const w = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `u${i}`, name: `W${i}`, avatar: null }));
const song = (o: Partial<SplitSong>): SplitSong => ({ id: "s", title: "Song", mine: true, updatedAt: "", writers: w(2), myPct: 50, sheet: null, listed: false, earnedPence: 0, invite: null, ...o });
const sheet = (o: Partial<NonNullable<SplitSong["sheet"]>> = {}) => ({ version: 1, status: "pending", createdAt: "2027-01-07T12:00:00Z", signed: 1, total: 2, needsMe: false, unsigned: ["Amara"], ...o });

test("statusOf covers every case", () => {
  assert.equal(statusOf(song({ invite: { by: "Kofi", role: "lyricist", pct: 30 } })).key, "invited");
  assert.equal(statusOf(song({ writers: w(1) })).label, "Solo, no sheet yet");
  assert.equal(statusOf(song({})).label, "No split sheet yet");
  assert.equal(statusOf(song({ sheet: sheet({ status: "signed", signed: 2 }) })).label, "Signed");
  assert.equal(statusOf(song({ writers: w(1), sheet: sheet({ status: "signed", total: 1, signed: 1, unsigned: [] }) })).label, "Solo");
  assert.equal(statusOf(song({ sheet: sheet({ needsMe: true }) })).label, "Sign now");
  assert.equal(statusOf(song({ sheet: sheet() })).label, "1 of 2 signed");
});

test("needsYou: invites, then signing, then reminders, then missing sheets", () => {
  const list = [
    song({ id: "r", title: "Sunrise", sheet: sheet() }),
    song({ id: "d", title: "Draft", writers: w(3) }),
    song({ id: "i", title: "Night Bus", invite: { by: "Kofi", role: "lyricist", pct: 30 } }),
    song({ id: "g", title: "Lagos Nights", myPct: 40, sheet: sheet({ version: 2, needsMe: true }) }),
    song({ id: "ok", sheet: sheet({ status: "signed", signed: 2, unsigned: [] }) }),
  ];
  assert.deepEqual(needsYou(list, NOW).map((n) => [n.songId, n.kind, n.text]), [
    ["i", "invite", "Kofi invited you to “Night Bus” as lyricist with 30%"],
    ["g", "sign", "Sign version 2 of “Lagos Nights”: your share 40%"],
    ["r", "remind", "Amara hasn't signed “Sunrise” yet (sent 3 days ago)"],
    ["d", "start", "“Draft” has 3 writers but no split sheet"],
  ]);
  assert.match(needsYou([song({ sheet: sheet({ unsigned: ["A", "B"], total: 3 }) })], NOW)[0].text, /^2 co-writers haven't signed/);
});

test("summary counts and unlisted signed songs", () => {
  const s = splitsSummary([
    song({ id: "a", title: "A", sheet: sheet({ status: "signed", signed: 2, unsigned: [] }), earnedPence: 12640, listed: true }),
    song({ id: "b", title: "B", sheet: sheet({ status: "signed", signed: 2, unsigned: [] }) }),
    song({ id: "c", sheet: sheet() }),
    song({ id: "d", invite: { by: "K", role: "composer", pct: null }, earnedPence: 999 }),
  ]);
  assert.deepEqual({ ...s, unlisted: s.unlisted.map((x) => x.id) }, { songs: 3, signed: 2, waiting: 1, needs: 2, earnedPence: 12640, unlisted: ["b"] });
});

test("checkNewSheet", () => {
  assert.equal(checkNewSheet("Song", [{ userId: "a", pct: 50 }, { userId: "b", pct: 50 }]), null);
  assert.equal(checkNewSheet("Song", [{ userId: "a", pct: 33.33 }, { userId: "b", pct: 33.33 }, { userId: "c", pct: 33.34 }]), null);
  assert.match(checkNewSheet("Song", [{ userId: "a", pct: 60 }, { userId: "b", pct: 50 }])!, /add up to 110%/);
  assert.match(checkNewSheet("", [{ userId: "a", pct: 100 }])!, /title/);
  assert.match(checkNewSheet("Song", [{ userId: "a", pct: 50 }, { userId: "a", pct: 50 }])!, /only be on the sheet once/);
  assert.match(checkNewSheet("Song", [{ userId: "a", pct: 0 }, { userId: "b", pct: 100 }])!, /more than 0%/);
  assert.match(checkNewSheet("Song", [{ userId: "a", pct: 33.333 }, { userId: "b", pct: 66.667 }])!, /2 decimals/);
});
