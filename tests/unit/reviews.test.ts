import { test } from "node:test";
import assert from "node:assert/strict";
import { ago, canEdit, checkReview, cleanTags, firstName, inWindow, ratingLabel, summarise } from "../../lib/reviews/core";
import { REPORT_TARGETS, targetHref } from "../../lib/reports/catalog";

test("reviews: checks", () => {
  assert.equal(checkReview({ rating: 5 }, "buyer_to_seller"), null);
  assert.equal(checkReview({ rating: 4, tags: ["As described", "Fast delivery"], body: "Great" }, "buyer_to_seller"), null);
  assert.match(checkReview({ rating: 0 }, "buyer_to_seller") ?? "", /1 to 5/);
  assert.match(checkReview({ rating: 3.5 }, "buyer_to_seller") ?? "", /1 to 5/);
  assert.match(checkReview({ rating: 5, tags: ["Paid quickly"] }, "buyer_to_seller") ?? "", /tags/); // a seller tag on a buyer review
  assert.equal(checkReview({ rating: 5, tags: ["Paid quickly"] }, "seller_to_buyer"), null);
  assert.match(checkReview({ rating: 1, body: "bad" }, "buyer_to_seller") ?? "", /what went wrong/); // low ratings need a reason
  assert.equal(checkReview({ rating: 2, body: "Arrived two weeks late and damaged." }, "buyer_to_seller"), null);
  assert.deepEqual(cleanTags(["As described", "As described", "hack"], "buyer_to_seller"), ["As described"]);
});

test("reviews: summary, breakdown and Top rated", () => {
  const s = summarise([{ rating: 5, tags: ["As described"] }, { rating: 5, tags: ["As described", "Fast delivery"] }, { rating: 4 }, { rating: 3 }, { rating: 1 }]);
  assert.equal(s.avg, 3.6);
  assert.equal(s.count, 5);
  assert.deepEqual(s.dist, [2, 1, 1, 0, 1]);
  assert.deepEqual(s.tags[0], { tag: "As described", n: 2 });
  assert.equal(s.topRated, false);
  const top = summarise(Array.from({ length: 10 }, (_, i) => ({ rating: i === 0 ? 4 : 5 })));
  assert.equal(top.avg, 4.9);
  assert.equal(top.topRated, true);
  assert.equal(summarise(Array.from({ length: 9 }, () => ({ rating: 5 }))).topRated, false); // needs 10 reviews
  assert.equal(summarise([]).avg, 0);
  assert.equal(ratingLabel({ avg: 4.8, count: 31 }), "4.8 ★ (31)");
});

test("reviews: windows, names, dates", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  assert.equal(canEdit("2026-12-09T13:00:00Z", now), true);
  assert.equal(canEdit("2026-12-08T11:00:00Z", now), false);
  assert.equal(inWindow("2026-11-01T12:00:00Z", now), true);
  assert.equal(inWindow("2026-09-01T12:00:00Z", now), false); // over 60 days
  assert.equal(inWindow("2026-12-11T12:00:00Z", now), false); // not complete yet
  assert.equal(inWindow(null, now), false);
  assert.equal(firstName("Amara Osei"), "Amara");
  assert.equal(firstName("amara@example.com", "amarao"), "amarao"); // never an email
  assert.equal(ago("2026-12-07T12:00:00Z", now), "3 days ago");
});

test("reviews: can be reported and opened by the team", () => {
  assert.ok((REPORT_TARGETS as readonly string[]).includes("review"));
  assert.equal(targetHref("review", "abc"), "/admin/reviews/abc");
});
