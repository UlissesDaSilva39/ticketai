import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanContact, cleanTravels, cleanVenues, compactNum, keyStats, nextDays, MAX_VENUES } from "../../lib/epk/core";

test("epk booking: venues are trimmed, de-duplicated and capped", () => {
  assert.deepEqual(cleanVenues("Jazz Café,  koko , Koko,\nBoiler Room,,"), ["Jazz Café", "koko", "Boiler Room"]);
  assert.deepEqual(cleanVenues(["  A  ", "a", 5]), ["A", "5"]);
  assert.equal(cleanVenues(Array.from({ length: 30 }, (_, i) => `V${i}`)).length, MAX_VENUES);
  assert.equal(cleanVenues(["x".repeat(90)])[0].length, 60);
  assert.deepEqual(cleanVenues(null), []);
});

test("epk booking: contact keeps emails and phone numbers off the page", () => {
  assert.deepEqual(cleanContact("  Management:   Echo Chamber "), { ok: true, value: "Management: Echo Chamber" });
  assert.deepEqual(cleanContact(""), { ok: true, value: null });
  assert.equal(cleanContact("book@echo.com").ok, false);
  assert.equal(cleanContact("Call +44 7700 900123").ok, false);
  assert.equal(cleanContact("x".repeat(121)).ok, false);
  assert.equal(cleanContact("Agent: 2Tone (since 2019)").ok, true);
});

test("epk booking: travels is short or empty", () => {
  assert.equal(cleanTravels("  UK-wide "), "UK-wide");
  assert.equal(cleanTravels(""), null);
  assert.equal(cleanTravels("x".repeat(80))!.length, 40);
});

test("epk booking: next 4 weeks marks taken days", () => {
  const d = nextDays([{ day: "2026-12-16", status: "blocked" }, { day: "2027-01-01", status: "booked" }, { day: "2027-03-01", status: "booked" }], "2026-12-13");
  assert.equal(d.length, 28);
  assert.equal(d[0].day, "2026-12-13");
  assert.equal(d[3].status, "blocked");
  assert.equal(d.find((x) => x.day === "2027-01-01")!.status, "booked");
  assert.equal(d.find((x) => x.day === "2027-01-01")!.d, 1);
  assert.equal(d.at(-1)!.day, "2027-01-09");
  assert.equal(d.filter((x) => x.status !== "free").length, 2);
});

test("epk booking: key stats lead with streaming reach and fall back to GRID numbers", () => {
  const base = { spotify: null, youtube: null, followers: 0, gigs: 0, rating: null, reviews: 0, licences: 0, remixes: 0 };
  assert.deepEqual(keyStats({ ...base, spotify: 8900, youtube: 1_500_000, gigs: 42, rating: 4.9, reviews: 18, followers: 300 }).map((s) => s.v), ["8,900", "1.5M", "42", "4.9 ★"]);
  assert.deepEqual(keyStats({ ...base, followers: 12400, gigs: 1 }).map((s) => s.l), ["Show played", "Followers on GRID"]);
  assert.deepEqual(keyStats(base), []);
  assert.equal(compactNum(12400), "12.4k");
  assert.equal(compactNum(250000), "250k");
});
