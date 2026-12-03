import { test } from "node:test";
import assert from "node:assert/strict";
import { kindLabel } from "../../lib/orders/hub";
import { orderStage } from "../../lib/gear/catalog";

test("order hub labels", () => {
  assert.equal(kindLabel("digital"), "Download / merch");
  assert.equal(kindLabel("ticket"), "Ticket");
});

test("gear stage used by My orders: problem beats everything but a refund", () => {
  const base = { status: "paid", held: true, delivery_method: "delivery", paid_at: "2026-11-28T10:00:00Z", shipped_at: "2026-11-29T10:00:00Z", received_at: null, release_at: null, released_at: null, problem_at: "2026-12-02T09:00:00Z", refunded_at: null };
  assert.equal(orderStage(base as never, Date.parse("2026-12-03T00:00:00Z")), "Problem reported: GRID is reviewing");
  assert.equal(orderStage({ ...base, refunded_at: "2026-12-03T00:00:00Z" } as never), "Refunded");
});
