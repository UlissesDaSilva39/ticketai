import { test } from "node:test";
import assert from "node:assert/strict";
import { eventItem, gbp, licenceItem, listingItem, ownerHref, serviceItem } from "../../lib/posts/shop";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
test("beat: price, sold count, one-tap checkout", () => {
  const i = listingItem({ id: ID, seller_id: "s", kind: "beat", title: "Lagos Lights", price_pence: 2500, sales_count: 12, status: "active" });
  assert.equal(i.label, "Beat"); assert.equal(i.pricePence, 2750); // £25 + 10% GRID fee, as the buyer pays it
  assert.equal(listingItem({ id: ID, seller_id: "s", kind: "beat", title: "x", price_pence: 2500, status: "active" }, 0.05).pricePence, 2625); // Premium seller assert.equal(i.proof, "12 sold"); assert.equal(i.action.checkout, true); assert.equal(i.available, true);
  assert.equal(listingItem({ id: ID, seller_id: "s", kind: "beat", title: "x", price_pence: 500, status: "paused" }).available, false);
  assert.equal(listingItem({ id: ID, seller_id: "s", kind: "beat", title: "x", price_pence: 500, pay_what_you_want: true, status: "active" }).priceFrom, true);
});
test("gear: offers button only when offers are accepted; sold out", () => {
  const g = listingItem({ id: ID, seller_id: "s", kind: "gear", title: "CDJ-3000", price_pence: 210000, condition: "excellent", accepts_offers: true, shipping_pence: 0, status: "active", quantity: 1 });
  assert.equal(g.kind, "gear"); assert.equal(g.action.href, `/marketplace/gear/${ID}`); assert.equal(g.secondary?.label, "Make an offer"); assert.match(g.detail!, /Excellent · Free delivery/);
  assert.equal(listingItem({ id: ID, seller_id: "s", kind: "gear", title: "x", price_pence: 100, status: "active", quantity: 0 }).available, false);
});
test("service: from the cheapest package, rating", () => {
  const s = serviceItem({ id: ID, seller_id: "s", title: "Mixing & mastering", specialty: "Mixing", packages: [{ price_pence: 12000, delivery_days: 7 }, { price_pence: 6000, delivery_days: 5 }], rating_avg: 4.9, rating_count: 31, status: "active", mode: "remote" });
  assert.equal(s.pricePence, 6300); assert.equal(s.priceFrom, true); // £60 + 5% GRID service fee assert.equal(s.proof, "4.9 ★ (31)"); assert.match(s.detail!, /delivery in 5 days/); assert.equal(s.action.href, `/services/${ID}`);
});
test("licence: three prices; nothing offered = unavailable", () => {
  const l = licenceItem({ id: ID, owner_id: "o", track_title: "Lagos Lights", artist_name: "Maya", price_creator: 1900, price_commercial: 14900, price_sync: null, deals_count: 8, status: "active" });
  assert.deepEqual(l.licence, { creator: 2090, commercial: 16390, sync: null }); assert.equal(l.pricePence, 2090); // GRID fee included assert.equal(l.proof, "8 licences sold");
  assert.equal(licenceItem({ id: ID, owner_id: "o", track_title: "x", artist_name: "y", status: "active" }).available, false);
});
test("event: cheapest ticket in pounds → pence; free; past event unavailable", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  const e = eventItem({ id: ID, organizer_id: "o", title: "Afro Night", start_date: "2026-12-12T21:00:00Z", status: "published", ticket_types: [{ price: 15 }, { price: 25.5 }] }, now);
  assert.equal(e.pricePence, 1575); assert.equal(e.priceFrom, true); assert.equal(e.available, true); // £15 + 75p booking fee
  assert.equal(e.action.href, `/event/${ID}`);
  assert.equal(eventItem({ id: ID, organizer_id: "o", title: "x", status: "published", ticket_types: [{ price: 0 }] }, now).free, true);
  assert.equal(eventItem({ id: ID, organizer_id: "o", title: "x", start_date: "2026-11-01T21:00:00Z", status: "published" }, now).available, false);
});
test("money and owner links", () => {
  assert.equal(gbp(2500), "£25"); assert.equal(gbp(1990), "£19.90"); assert.equal(gbp(210000), "£2,100");
  assert.equal(ownerHref(serviceItem({ id: ID, seller_id: "s", title: "x", packages: [], status: "active" })), `/services/${ID}/edit`);
});
