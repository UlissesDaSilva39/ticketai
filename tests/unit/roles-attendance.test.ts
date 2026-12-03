import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanMusicRoles, musicRoleLabels } from "../../lib/music-roles";
import { attendance, attendanceCsv } from "../../lib/events/attendance";

test("roles: only known roles, no repeats, max 6, never admin", () => {
  assert.deepEqual(cleanMusicRoles(["artist", "admin", "producer", "artist", "hacker"]), ["artist", "producer"]);
  assert.equal(cleanMusicRoles(["artist", "producer", "dj", "songwriter", "vocalist", "musician", "composer"]).length, 6);
  assert.deepEqual(musicRoleLabels(["dj", "a_and_r"]).map((r) => r.label), ["DJ", "A&R"]);
  assert.deepEqual(musicRoleLabels(null), []);
});

test("attendance: counts, rates, types and arrival slots", () => {
  const rows = [
    { ticket_type: "Early bird", price: 10, status: "used", checked_in_at: "2026-12-05T21:05:00Z" },
    { ticket_type: "Early bird", price: 10, status: "used", checked_in_at: "2026-12-05T21:40:00Z" },
    { ticket_type: "Standard", price: 15, status: "active", checked_in_at: null },
    { ticket_type: "Standard", price: 15, status: "cancelled", checked_in_at: null },
  ];
  const a = attendance(rows, "2026-12-05T21:00:00Z", new Date("2026-12-07T00:00:00Z"));
  assert.equal(a.sold, 3);
  assert.equal(a.checkedIn, 2);
  assert.equal(a.notYet, 1);
  assert.equal(a.cancelled, 1);
  assert.equal(a.rate, 66.7);
  assert.equal(a.ended, true);
  assert.deepEqual(a.byType.map((t) => [t.type, t.sold, t.checkedIn]), [["Early bird", 2, 2], ["Standard", 1, 0]]);
  assert.deepEqual(a.arrivals.map((x) => x.count), [1, 1]);
  assert.equal(attendance([], null).rate, 0);
});

test("attendance CSV neutralises spreadsheet formulas", () => {
  const csv = attendanceCsv([{ id: "t1", ticket_type: "=HYPERLINK(\"x\")", price: 5, status: "used", checked_in_at: null }]);
  assert.ok(csv.split("\n")[1].startsWith("t1,\"'=HYPERLINK"));
});
