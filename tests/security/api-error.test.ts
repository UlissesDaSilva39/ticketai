// The API error handler must never leak internal details. Run: npm run test:security
import { test } from "node:test";
import assert from "node:assert/strict";
import { apiError, HttpError, GENERIC_ERROR } from "../../lib/security/api-error";

test("unexpected errors return a generic message with no stack or database details", async () => {
  const orig = console.error;
  console.error = () => {};
  try {
    const res = apiError(Object.assign(new Error('relation "public.users" does not exist'), { code: "42P01" }), "test");
    assert.equal(res.status, 500);
    const body = await res.json();
    assert.equal(body.error, GENERIC_ERROR);
    const text = JSON.stringify(body);
    assert.ok(!text.includes("users") && !text.includes("42P01") && !text.includes("at "));
  } finally {
    console.error = orig;
  }
});

test("HttpError passes its safe message and status through", async () => {
  const res = apiError(new HttpError(403, "You can only change your own things."), "test");
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error, "You can only change your own things.");
});
