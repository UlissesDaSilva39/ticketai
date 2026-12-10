import { test } from "node:test";
import assert from "node:assert/strict";
import { sellerFeeOn, withSellerFee, ticketAllIn, ticketFeeEach, ticketFromAllIn, ticketOnSale, ticketOrderFee, ticketBookingFee } from "../../lib/fees";
import { buyerFee, orderBuyerFee, withBuyerFee } from "../../lib/services/catalog";
import { claimedPrices, misleadingPriceClaim } from "../../lib/pricing/claims";
import { priceFrom } from "../../lib/utils";

test("honest prices: a ticket's price includes its booking fee", () => {
  assert.equal(ticketFeeEach(16), 0.8);
  assert.equal(ticketAllIn(16), 16.8);
  assert.equal(ticketAllIn(36), 37.8);
  assert.equal(ticketAllIn(12.5), 13.13);
  assert.equal(ticketAllIn(0), 0);
});

test("honest prices: 'From' only counts tickets on sale", () => {
  const types = [{ name: "Early bird", price: 12, quantity: 50 }, { name: "General", price: 16, quantity: 200 }, { name: "VIP", price: 36, quantity: 20 }];
  assert.equal(ticketFromAllIn(types), 12.6);
  assert.equal(ticketFromAllIn(types, new Map([["Early bird", 50]])), 16.8); // early bird sold out
  assert.equal(ticketFromAllIn([{ price: 10, quantity: 0 }, { price: 20 }]), 21);
  assert.equal(ticketFromAllIn([{ price: 10, hidden: true }, { price: 20, active: false }]), null);
  assert.equal(ticketFromAllIn([{ price: 0 }, { price: 20 }]), 21); // cheapest paid ticket
  assert.equal(ticketFromAllIn([{ price: 0 }]), 0);
  assert.equal(ticketFromAllIn([]), null);
  assert.equal(ticketOnSale({ name: "A", price: 5, quantity: 2 }, new Map([["A", 1]])), true);
  assert.equal(ticketOnSale({ name: "A", price: 5, quantity: 2 }, new Map([["A", 2]])), false);
  assert.equal(priceFrom(types), "From £12.60");
  assert.equal(priceFrom([{ price: 10, quantity: 0 }]), "Sold out");
});

test("honest prices: '£X each' always adds up to the order total", () => {
  for (const price of [16, 12.5, 9.99, 33.33, 7]) {
    for (const qty of [1, 2, 3, 7]) {
      const fee = ticketOrderFee([{ price, qty }]);
      const total = Math.round((price * qty + fee) * 100) / 100;
      assert.equal(total, Math.round(ticketAllIn(price) * qty * 100) / 100, `${qty} × £${price}`);
    }
  }
  // Mixed tickets add up too.
  assert.equal(ticketOrderFee([{ price: 16, qty: 2 }, { price: 36, qty: 1 }]), 3.4);
  // With a promo code: 5% of the discounted subtotal (as before).
  assert.equal(ticketOrderFee([{ price: 20, qty: 2 }], 10), ticketBookingFee(30));
});

test("honest prices: service packages and extras include the 5% service fee", () => {
  assert.equal(withBuyerFee(10000), 10500);
  assert.equal(buyerFee(6000), 300);
  const addons = [{ price_pence: 2999 }, { price_pence: 1500 }];
  const fee = orderBuyerFee(10000, addons);
  assert.equal(10000 + 2999 + 1500 + fee, withBuyerFee(10000) + withBuyerFee(2999) + withBuyerFee(1500));
});

test("honest prices: sellers can't advertise a price nobody can pay", () => {
  assert.deepEqual(claimedPrices("GRID tour tee, from £15!").map((c) => c.pence), [1500]);
  assert.deepEqual(claimedPrices("Mixing as low as £49.99 and only £5").map((c) => c.pence), [4999, 500]);
  assert.match(misleadingPriceClaim(["GRID tour tee, from £15!"], 2000) ?? "", /lowest price anyone can pay is £20\.00/);
  assert.equal(misleadingPriceClaim(["GRID tour tee, from £20"], 2000), null);
  assert.equal(misleadingPriceClaim(["Tee £25, quality cotton"], 2000), null); // not a "from" claim
  assert.equal(misleadingPriceClaim([null, "Tickets just £10"], 1050), "Your listing says \"just £10\", but the lowest price anyone can pay is £10.50. Please change it so buyers see the real price (UK consumer law).");
  assert.equal(misleadingPriceClaim(["from £1"], null), null);
});

test("honest prices: beats, licences and stems include the seller's GRID fee, same rounding as checkout", () => {
  assert.equal(withSellerFee(2499, 0.1), 2749); // £24.99 + £2.50
  assert.equal(withSellerFee(2499, 0.05), 2624); // Premium seller: £24.99 + £1.25
  assert.equal(withSellerFee(14900, 0.1), 16390);
  for (const p of [100, 499, 999, 1234, 2499, 50000]) for (const r of [0.1, 0.05]) assert.equal(withSellerFee(p, r) - p, Math.round(p * r));
  assert.equal(sellerFeeOn(1500, 0.1), 150);
});
