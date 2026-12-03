// GRID Marketplace Gear rules. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEPARTMENTS, effectiveRelease, gearMoney, milesBetween, orderActions, orderStage, postcodeArea, validateGear, type HeldOrder } from "../../lib/gear/catalog";

const P = "https://x.supabase.co/storage/v1/object/public/post-media/";
const base = { title: "Pioneer DJ CDJ-3000", department: "dj", category: "media-players-cdjs", condition: "excellent", price_pence: 175000, delivery: true, shipping_pence: 2500, collection: true, postcode: "E8 1AB", photos: [P + "u/1.jpg"] };

test("10 sections with unique ids", () => {
  assert.equal(DEPARTMENTS.length, 10);
  const ids = DEPARTMENTS.flatMap((d) => d.categories.map((c) => `${d.id}/${c.id}`));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(DEPARTMENTS.find((d) => d.id === "dj")!.categories.some((c) => c.id === "media-players-cdjs"));
});

test("postcode areas and distance", () => {
  assert.equal(postcodeArea("e8 1ab"), "E8");
  assert.equal(postcodeArea("SW1A 1AA"), "SW1A");
  assert.equal(postcodeArea("m1"), "M1");
  assert.equal(postcodeArea("nonsense"), null);
  const london = { lat: 51.5072, lng: -0.1276 }, manchester = { lat: 53.4808, lng: -2.2426 };
  assert.ok(Math.abs(milesBetween(london, manchester) - 163) < 5);
});

test("validates a gear listing", () => {
  const r = validateGear(base, P);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.postcode_area, "E8");
    assert.equal(r.value.seller_type, "private");
    assert.equal(r.value.returns_days, null);
  }
  const shop = validateGear({ ...base, seller_type: "business", returns_days: 7 }, P);
  assert.ok(shop.ok && shop.value.returns_days === 14, "shops must offer at least 14 days");
  const errs: [Record<string, unknown>, RegExp][] = [
    [{ ...base, photos: [] }, /photo/],
    [{ ...base, photos: ["https://evil.example/x.jpg"] }, /photo/],
    [{ ...base, category: "turntables-xx" }, /type/],
    [{ ...base, condition: "ok" }, /condition/],
    [{ ...base, price_pence: 6_000_000 }, /£50,000/],
    [{ ...base, delivery: false, collection: false }, /delivery, collection/],
    [{ ...base, delivery: false, postcode: "" }, /postcode/],
    [{ ...base, accepts_offers: true, min_offer_pence: 200000 }, /lowest offer/],
  ];
  for (const [input, re] of errs) {
    const v = validateGear(input, P);
    assert.ok(!v.ok && re.test(v.error), `${JSON.stringify(input).slice(0, 60)} → ${!v.ok ? v.error : "ok"}`);
  }
});

test("money: buyer pays price + delivery, seller pays 6% (3% Premium)", () => {
  assert.deepEqual(gearMoney(175000, 2500, 0.06), { buyerPays: 177500, fee: 10500, sellerGets: 167000 });
  assert.equal(gearMoney(175000, 0, 0.03).fee, 5250);
});

const now = new Date("2026-12-20T12:00:00Z").getTime();
const order = (o: Partial<HeldOrder>): HeldOrder => ({ status: "paid", held: true, delivery_method: "delivery", paid_at: "2026-12-01T12:00:00Z", shipped_at: null, received_at: null, release_at: null, released_at: null, problem_at: null, refunded_at: null, ...o });

test("held payment: released on receipt or automatically, never while a problem is open", () => {
  assert.equal(effectiveRelease(order({}), now), null, "not sent: held");
  assert.equal(effectiveRelease(order({ shipped_at: "2026-12-10T12:00:00Z", release_at: "2026-12-20T11:00:00Z" }), now), "2026-12-20T11:00:00Z", "auto-release time passed");
  assert.equal(effectiveRelease(order({ shipped_at: "2026-12-10T12:00:00Z", release_at: "2026-12-20T11:00:00Z", problem_at: "2026-12-15T00:00:00Z" }), now), null, "problem reported: held");
  assert.equal(effectiveRelease(order({ released_at: "2026-12-12T00:00:00Z" }), now), "2026-12-12T00:00:00Z");
  assert.equal(effectiveRelease(order({ held: false }), now), "2026-12-01T12:00:00Z", "digital items as before");
  assert.equal(effectiveRelease(order({ status: "refunded", release_at: "2026-12-02T00:00:00Z" }), now), null);
});

test("what each side can do", () => {
  const fresh = order({ paid_at: "2026-12-19T12:00:00Z" });
  assert.deepEqual(orderActions(fresh, "seller", now), { ship: true, collected: false });
  assert.deepEqual(orderActions(fresh, "buyer", now), { received: false, report: true, cancel: false });
  assert.equal(orderActions(order({}), "buyer", now).cancel, true, "not sent after 7 days: buyer can cancel");
  const sent = order({ shipped_at: "2026-12-18T12:00:00Z", release_at: "2026-12-28T12:00:00Z" });
  assert.deepEqual(orderActions(sent, "buyer", now), { received: true, report: true, cancel: false });
  assert.deepEqual(orderActions(order({ delivery_method: "collection" }), "seller", now), { ship: false, collected: true });
  assert.match(orderStage(sent, now), /on its way/);
  assert.match(orderStage(order({ problem_at: "x" }), now), /Problem/);
});
