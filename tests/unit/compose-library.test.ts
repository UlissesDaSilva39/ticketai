import { test } from "node:test";
import assert from "node:assert/strict";
import { brokenPromises, checkOffer, checkRequest, composerEarn, feeFor, feeRateFor, libraryFilters, toPence } from "../../lib/compose/library-core";

test("library: prices in pounds become pence", () => {
  assert.equal(toPence("4.99"), 499);
  assert.equal(toPence("£49"), 4900);
  assert.equal(toPence(12.5), 1250);
  assert.equal(toPence("4.999"), null);
  assert.equal(toPence("abc"), null);
  assert.equal(toPence(-1 as unknown as string), -100);
});

test("library: GRID keeps 20%, Premium composers 10%", () => {
  assert.equal(feeRateFor("free"), 0.2);
  assert.equal(feeRateFor("pro"), 0.2);
  assert.equal(feeRateFor("premium"), 0.1);
  assert.equal(feeFor(499, 0.2), 100);
  assert.equal(composerEarn(499, 0.2), 399);
  assert.equal(composerEarn(4000, 0.1), 3600);
});

test("library: offers are checked", () => {
  assert.deepEqual(checkOffer({ price: "4.99", exclusive: "49", split: 5 }), { pricePence: 499, exclusivePence: 4900, splitPct: 5 });
  assert.deepEqual(checkOffer({ price: "4.99", exclusive: "", split: 7.5 }), { pricePence: 499, exclusivePence: null, splitPct: 7.5 });
  assert.match(checkOffer({ price: "0.10", split: 5 }) as string, /£0.99/);
  assert.match(checkOffer({ price: "10", exclusive: "9.99", split: 5 }) as string, /more than/);
  assert.match(checkOffer({ price: "4.99", split: 50 }) as string, /split share/);
});

test("wanted: requests are checked", () => {
  const ok = checkRequest({ part: "bass", title: "  Bass   line for house ", fee: "40", split: 10 });
  assert.deepEqual(ok, { part: "bass", title: "Bass line for house", details: null, feePence: 4000, splitPct: 10 });
  assert.match(checkRequest({ part: "full_mix", title: "Mix it", fee: "40", split: 5 }) as string, /part/);
  assert.match(checkRequest({ part: "bass", title: "Bass", fee: "5", split: 5 }) as string, /£10/);
});

test("splits: promised shares must be kept", () => {
  const promises = [{ userId: "ada", pct: 5 }, { userId: "kemi", pct: 7.5 }];
  assert.deepEqual(brokenPromises([{ userId: "me", pct: 87.5 }, { userId: "ada", pct: 5 }, { userId: "kemi", pct: 7.5 }], promises), []);
  assert.deepEqual(brokenPromises([{ userId: "me", pct: 95 }, { userId: "ada", pct: 5 }], promises), [{ userId: "kemi", pct: 7.5 }]);
  assert.deepEqual(brokenPromises([{ userId: "me", pct: 96 }, { userId: "ada", pct: 4 }], [{ userId: "ada", pct: 2.5 }, { userId: "ada", pct: 2.5 }]), [{ userId: "ada", pct: 5 }]);
});

test("library: filters are cleaned", () => {
  const f = libraryFilters({ part: "bass", q: "deep%),or(x", genre: "House<script>", bpmMin: "120", bpmMax: "100", sort: "drop" });
  assert.equal(f.part, "bass");
  assert.equal(f.q, "deep or x");
  assert.equal(f.genre, "Housescript");
  assert.equal(f.bpmMin, 120);
  assert.equal(f.bpmMax, 0);
  assert.equal(f.sort, "popular");
  assert.equal(libraryFilters({ part: "full_mix" }).part, "");
});
