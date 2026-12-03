// Gear offers and saved-search alerts. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkOffer, cleanQuery, describeSearch, matchesSearch, offerActions, offerStatus } from "../../lib/gear/offers";

const L = { price_pence: 175000, accepts_offers: true, min_offer_pence: 160000 };

test("offer rules", () => {
  assert.deepEqual(checkOffer(165000, L), { ok: true });
  assert.match((checkOffer(150000, L) as { error: string }).error, /below what the seller will accept/);
  assert.ok((checkOffer(150000, L) as { tooLow?: boolean }).tooLow);
  assert.match((checkOffer(175000, L) as { error: string }).error, /full price/);
  assert.match((checkOffer(50000, { ...L, min_offer_pence: null }) as { error: string }).error, /half/);
  assert.match((checkOffer(165000, { ...L, accepts_offers: false }) as { error: string }).error, /isn't taking offers/);
});

test("offer status, expiry and who can do what", () => {
  const now = new Date("2026-12-10T12:00:00Z").getTime();
  const o = { status: "pending", amount_pence: 165000, counter_pence: null, agreed_pence: null, expires_at: "2026-12-11T12:00:00Z" };
  assert.deepEqual(offerActions(o, "seller", now), { accept: true, decline: true, counter: true });
  assert.deepEqual(offerActions(o, "buyer", now), { accept_counter: false, withdraw: true, pay: false });
  assert.equal(offerStatus({ ...o, expires_at: "2026-12-09T00:00:00Z" }, now), "expired");
  assert.deepEqual(offerActions({ ...o, status: "countered", counter_pence: 170000 }, "buyer", now), { accept_counter: true, withdraw: true, pay: false });
  assert.equal(offerActions({ ...o, status: "accepted", agreed_pence: 165000 }, "buyer", now).pay, true);
  assert.equal(offerActions({ ...o, status: "accepted", expires_at: "2026-12-01T00:00:00Z" }, "buyer", now).pay, false, "agreed price expires after 48h");
});

const listing = { department: "dj", category: "turntables", title: "Technics SL-1210 MK7", brand: "Technics", model: "SL-1210 MK7", condition: "excellent", price_pence: 60000, shipping_pence: null, collection: true, lat: 51.55, lng: -0.06, seller_type: "private", accepts_offers: true };

test("saved search matching", () => {
  const q = cleanQuery({ dept: "dj", cat: "turntables", q: "technics 1210", cond: ["mint", "excellent", "nope"], min: "200", max: "900" });
  assert.deepEqual(q.cond, ["mint", "excellent"]);
  assert.ok(matchesSearch(listing, q));
  assert.ok(!matchesSearch({ ...listing, price_pence: 95000 }, q), "over max");
  assert.ok(!matchesSearch({ ...listing, condition: "fair" }, q));
  assert.ok(!matchesSearch({ ...listing, title: "Reloop RP-7000", brand: "Reloop", model: "RP-7000" }, q));
  const near = { ...cleanQuery({ near: "e8", radius: 10 }), nearLat: 51.545, nearLng: -0.058 };
  assert.ok(matchesSearch(listing, near), "collection nearby");
  assert.ok(!matchesSearch({ ...listing, lat: 53.48, lng: -2.24 }, near), "collection in Manchester, too far");
  assert.ok(matchesSearch({ ...listing, lat: 53.48, lng: -2.24, shipping_pence: 1500 }, near), "far, but can be delivered");
  assert.equal(describeSearch(q), "DJ Gear › Turntables · “technics 1210” · Mint, Excellent · £200–£900");
  assert.equal(cleanQuery({ dept: "nope", cat: "turntables" }).cat, null);
});
