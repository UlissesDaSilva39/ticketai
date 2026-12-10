import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, dateRange, hrefWith, isFestival, parseFilters, priceFrom, priceLabel } from "../../lib/discover/core";

test("discover: filters from the address are cleaned", () => {
  const f = parseFilters({ q: "techno%),or(id.eq.1", city: "London<script>", when: "forever", price: "under20", page: "999" });
  assert.equal(f.q, "techno or id.eq.1");
  assert.equal(f.city, "London script");
  assert.equal(f.when, "");
  assert.equal(f.price, "under20");
  assert.equal(f.page, 10);
  assert.equal(clean(42), "");
});

test("discover: links keep filters and drop empty ones", () => {
  const f = parseFilters({ q: "house", city: "London" });
  assert.equal(hrefWith("/discover/events", f, { when: "weekend" }), "/discover/events?q=house&city=London&when=weekend");
  assert.equal(hrefWith("/discover/events", f, { q: "", city: "" }), "/discover/events");
});

test("discover: ticket prices (pounds) to pence, cheapest on sale first, booking fee included", () => {
  assert.equal(priceFrom([{ price: 25 }, { price: "12.5" }]), 1313); // £12.50 + £0.63 booking fee
  assert.equal(priceFrom([{ price: 10, quantity: 0 }, { price: 20 }]), 2100); // closed type never sets "From"
  assert.equal(priceFrom([{ price: 10, quantity: 0 }]), null);
  assert.equal(priceFrom([{ price: 0 }]), 0);
  assert.equal(priceFrom([]), null);
  assert.equal(priceLabel(1250), "From £12.50");
  assert.equal(priceLabel(0), "Free");
  assert.equal(priceLabel(null), "See details");
});

test("discover: festivals and date ranges", () => {
  assert.ok(isFestival({ title: "Peckham Summer Festival" }));
  assert.ok(isFestival({ title: "x", event_type: "festival" }));
  assert.ok(!isFestival({ title: "Festive party night" }));
  const wed = new Date("2026-12-09T12:00:00Z");
  const wk = dateRange("weekend", wed);
  assert.equal(wk.from.toISOString(), "2026-12-11T17:00:00.000Z");
  assert.equal(wk.to!.toISOString().slice(0, 10), "2026-12-13");
  const t = dateRange("tonight", wed);
  assert.equal(t.to!.toISOString(), "2026-12-09T23:59:59.999Z");
});
