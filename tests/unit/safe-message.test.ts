import { test } from "node:test";
import assert from "node:assert/strict";
import { HttpError, safeMessage } from "../../lib/security/api-error";

const FB = "Something went wrong. Please try again.";
test("friendly messages GRID wrote are kept", () => {
  assert.equal(safeMessage(new Error("Not enough coins")), "Not enough coins");
  assert.equal(safeMessage(new Error("You already applied to this job")), "You already applied to this job");
  assert.equal(safeMessage(new HttpError(403, "Only admins can do this.")), "Only admins can do this.");
});
test("database and code errors are hidden", () => {
  const pg = { message: 'duplicate key value violates unique constraint "follows_pkey"', code: "23505", details: "", hint: "" };
  assert.equal(safeMessage(pg), FB);
  assert.equal(safeMessage(new Error('relation "public.secret_table" does not exist')), FB);
  assert.equal(safeMessage(new Error("column profiles.stripe_customer_id does not exist")), FB);
  assert.equal(safeMessage(new TypeError("Cannot read properties of undefined (reading 'id')")), FB);
  assert.equal(safeMessage(new Error("fetch failed")), FB);
  assert.equal(safeMessage(new Error("Invalid API key provided: sk_live_abc")), FB);
  assert.equal(safeMessage(new Error("DeepSeek API error (401)")), FB);
  assert.equal(safeMessage(new Error("x".repeat(200))), FB);
  assert.equal(safeMessage(undefined, "Couldn't save."), "Couldn't save.");
  assert.equal(safeMessage("string error"), FB);
});
