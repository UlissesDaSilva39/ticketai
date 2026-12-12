import { test } from "node:test";
import assert from "node:assert/strict";
import { byNewest, emailOk, memberSince, musicLinks, passwordProblem, profileStrength, spentThisMonth, type Purchase } from "../../lib/settings/core";

test("profile strength and the next step", () => {
  assert.deepEqual(profileStrength({}), { pct: 0, next: "add a profile photo" });
  assert.deepEqual(profileStrength({ avatar_url: "a", full_name: "Maya Okafor", bio: "x", spotify: "s" }), { pct: 67, next: "say what you're open to" });
  assert.equal(profileStrength({ full_name: "maya@example.com" }).pct, 0, "an email isn't a name");
  assert.deepEqual(profileStrength({ avatar_url: "a", full_name: "M", bio: "x", spotify: "s", open_to: ["gigs"], cover_image: "c" }), { pct: 100, next: null });
});

test("music links, passwords, emails", () => {
  assert.deepEqual(musicLinks({ spotify: "x", youtube: "y" }), { set: ["Spotify", "YouTube"], missing: ["SoundCloud"] });
  assert.equal(passwordProblem("short1", "short1"), "Use at least 8 characters.");
  assert.equal(passwordProblem("longpassword", "longpassword"), "Use letters and at least one number.");
  assert.equal(passwordProblem("longpass1", "longpass2"), "The two passwords don't match.");
  assert.equal(passwordProblem("longpass1", "longpass1"), null);
  assert.ok(emailOk("maya@example.com") && !emailOk("maya@") && !emailOk("no at.com"));
  assert.equal(memberSince("2026-11-03T10:00:00Z"), "Nov 2026");
});

test("purchases: newest first, spent this month skips refunds and pending", () => {
  const p = (id: string, date: string, amountPence: number | null, status = "paid"): Purchase => ({ id, kind: "ticket", title: id, date, amountPence, status, href: null, receiptUrl: null });
  const list = [p("old", "2026-11-20T00:00:00Z", 999), p("a", "2026-12-03T00:00:00Z", 2520), p("b", "2026-12-05T00:00:00Z", 2090, "refunded"), p("c", "2026-12-06T00:00:00Z", 500, "pending"), p("d", "2026-12-07T00:00:00Z", 1000, "active")];
  assert.equal(spentThisMonth(list, new Date("2026-12-12T00:00:00Z")), 3520);
  assert.deepEqual(byNewest(list).map((x) => x.id), ["d", "c", "b", "a", "old"]);
});
