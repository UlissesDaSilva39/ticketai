import { test } from "node:test";
import assert from "node:assert/strict";
import { checkBooking, clashes, londonToUtc, monthGrid, utcToLondonInput } from "../../lib/orgs/calendar";
import { lineDiff, TEMPLATES } from "../../lib/orgs/contracts";

test("UK time in and out (winter and summer)", () => {
  assert.equal(londonToUtc("2026-12-12T21:00")!.toISOString(), "2026-12-12T21:00:00.000Z");
  assert.equal(londonToUtc("2026-07-12T21:00")!.toISOString(), "2026-07-12T20:00:00.000Z");
  assert.equal(utcToLondonInput("2026-07-12T20:00:00.000Z"), "2026-07-12T21:00");
  assert.equal(londonToUtc("nonsense"), null);
});

test("bookings: checks and fee", () => {
  assert.ok("error" in checkBooking({ title: "x", starts: "2026-12-12T22:00", ends: "2026-12-12T21:00" }));
  const b = checkBooking({ title: "Fabric", starts: "2026-12-12T22:00", ends: "2026-12-13T03:00", fee: "£1,250.50", kind: "gig" });
  assert.ok("row" in b && b.row.fee_pence === 125050);
  assert.ok("error" in checkBooking({ title: "x", starts: "2026-12-12T22:00", ends: "2026-12-13T03:00", fee: "lots" }));
});

test("clashes: same resource, overlapping, not cancelled", () => {
  const others = [
    { id: "a", title: "Fabric", starts_at: "2026-12-12T21:00:00Z", ends_at: "2026-12-13T03:00:00Z", resource: "Maya", status: "confirmed" },
    { id: "b", title: "XOYO", starts_at: "2026-12-12T22:00:00Z", ends_at: "2026-12-13T02:00:00Z", resource: "Kemi", status: "pencil" },
    { id: "c", title: "Old", starts_at: "2026-12-12T22:00:00Z", ends_at: "2026-12-13T02:00:00Z", resource: "maya", status: "cancelled" },
  ];
  assert.deepEqual(clashes({ starts_at: "2026-12-13T01:00:00Z", ends_at: "2026-12-13T05:00:00Z", resource: "MAYA", status: "pencil" }, others).map((x) => x.id), ["a"]);
  assert.equal(clashes({ starts_at: "2026-12-13T03:00:00Z", ends_at: "2026-12-13T05:00:00Z", resource: "Maya", status: "pencil" }, others).length, 0);
  assert.equal(clashes({ starts_at: "2026-12-12T21:00:00Z", ends_at: "2026-12-13T05:00:00Z", resource: null, status: "pencil" }, others).length, 0);
});

test("month grid starts on Monday", () => {
  const g = monthGrid("2026-12");
  assert.equal(g[0][0].day, "2026-11-30");
  assert.ok(g.every((w) => w.length === 7));
});

test("contract diff and templates", () => {
  const d = lineDiff("Fee: £300\nDeposit: £100", "Fee: £350\nDeposit: £100");
  assert.deepEqual(d.map((x) => x.kind), ["del", "add", "same"]);
  assert.ok(TEMPLATES.find((t) => t.id === "performance")!.body({ org: "O", other: "A", date: "12 Dec", venue: "Fabric", fee: "£300" }).includes("pay the Artist £300"));
});
