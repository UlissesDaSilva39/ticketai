// The plan engine is the single source of what each plan unlocks. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { FEATURES, defaultsFor, isFeatureKey, limitLabel } from "../../lib/entitlements/catalog";
import { GROUP_LIMITS } from "../../lib/groups/catalog";
import { SELLER_FEE_RATE, PREMIUM_SELLER_FEE_RATE, sellerFeeRate } from "../../lib/fees";

test("every feature has a value for every plan, of one type", () => {
  for (const [key, f] of Object.entries(FEATURES)) {
    const types = new Set(Object.values(f.values).map((v) => typeof v));
    assert.equal(types.size, 1, `${key} mixes types`);
    assert.deepEqual(Object.keys(f.values).sort(), ["free", "premium", "pro"], key);
  }
});

test("higher plans never get less than lower plans", () => {
  for (const [key, f] of Object.entries(FEATURES)) {
    const { free, pro, premium } = f.values as Record<string, number | boolean>;
    if (key === "seller_fee_rate" || key === "gear_fee_rate") {
      assert.ok(free >= pro && pro >= premium, "fees should fall as plans go up");
    } else {
      assert.ok(Number(free) <= Number(pro) && Number(pro) <= Number(premium), `${key} should rise with the plan`);
    }
  }
});

test("free members can still take part meaningfully", () => {
  const f = defaultsFor("free");
  assert.ok(f.new_chats_per_week > 0 && f.groups_owned > 0);
  assert.equal(f.seller_fee_rate, 0.1);
});

test("today's limits are unchanged by the move to the engine", () => {
  assert.deepEqual(GROUP_LIMITS, { free: 1, pro: 3, premium: 10 });
  assert.equal(defaultsFor("pro").new_chats_per_week, 30);
  assert.equal(defaultsFor("premium").new_chats_per_week, Infinity);
  assert.equal(defaultsFor("premium").monthly_post_boosts, 1);
  assert.equal(defaultsFor("premium").see_profile_viewers, true);
  assert.equal(defaultsFor("pro").see_profile_viewers, false);
  assert.equal(SELLER_FEE_RATE, 0.1);
  assert.equal(PREMIUM_SELLER_FEE_RATE, 0.05);
  assert.equal(sellerFeeRate("premium"), 0.05);
});

test("helpers", () => {
  assert.ok(isFeatureKey("groups_owned"));
  assert.ok(!isFeatureKey("make_me_admin"));
  assert.equal(limitLabel(Infinity), "Unlimited");
  assert.equal(limitLabel(3), "3");
});
