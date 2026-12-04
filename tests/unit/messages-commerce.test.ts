import { test } from "node:test";
import assert from "node:assert/strict";
import { itemLinks, meter, mentionsOffPlatformPayment, shareLink } from "../../lib/messages/commerce";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e", ID2 = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

test("spots payments outside GRID", () => {
  for (const t of ["Can I just do a bank transfer?", "my sort code is", "send it to my PayPal", "paypal.me/kofi", "I'll pay you directly", "cash app works", "let's do it off GRID", "IBAN please"]) assert.ok(mentionsOffPlatformPayment(t), t);
  for (const t of ["Book through GRID", "The transfer of the stems is done", "I'll pay on GRID", "the bank holiday gig", "cash flow is tight"]) assert.ok(!mentionsOffPlatformPayment(t), t);
});

test("finds GRID item links (any host, relative too), no repeats, at most 3", () => {
  const t = `Book me: https://grid.example/services/${ID} or /marketplace/gear/${ID2} and tickets /events/${ID} and /event/${ID} and /licensing/deal/${ID2}?licence=sync`;
  assert.deepEqual(itemLinks(t), [{ kind: "service", id: ID }, { kind: "gear", id: ID2 }, { kind: "licence", id: ID2 }]);
  assert.deepEqual(itemLinks(`grab it /marketplace?listing=${ID}`), [{ kind: "listing", id: ID }]);
  assert.deepEqual(itemLinks(`/services/${ID}/edit`), []);
  assert.deepEqual(itemLinks("no links here /services/123"), []);
});

test("share links round-trip", () => {
  for (const kind of ["service", "gear", "licence", "event", "listing"] as const) {
    assert.deepEqual(itemLinks(shareLink("https://x.app/", { kind, id: ID })), [{ kind, id: ID }]);
  }
});

test("new-chats meter", () => {
  assert.deepEqual(meter({ used: 3, limit: 5, tier: "free" }), { pct: 60, label: "3 of 5 used", left: 2, upsell: "Go Pro for 30 a week, or Premium for unlimited.", full: false });
  assert.equal(meter({ used: 7, limit: 5, tier: "free" })!.full, true);
  assert.equal(meter({ used: 7, limit: 5, tier: "free" })!.label, "5 of 5 used");
  assert.match(meter({ used: 1, limit: 30, tier: "pro" })!.upsell, /Premium/);
  assert.equal(meter({ used: 0, limit: Infinity, tier: "premium" }), null);
});
