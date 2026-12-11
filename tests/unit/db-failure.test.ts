import { test } from "node:test";
import assert from "node:assert/strict";
import { dbFailure } from "../../lib/security/api-error";

test("dbFailure turns database errors into clear reasons and logs the real one", () => {
  const logs: unknown[][] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => { logs.push(a); };
  try {
    assert.deepEqual(dbFailure({ code: "PGRST205", message: "Could not find the table 'public.service_quotes'" }, "POST x", "fb"), { message: "This feature isn't switched on yet. Please try again later.", status: 503 });
    assert.match(String(logs[0][0]), /SETUP NEEDED/);
    assert.equal((logs[0][1] as { message: string }).message, "Could not find the table 'public.service_quotes'");
    assert.equal(dbFailure({ code: "42P01" }, "x", "fb").status, 503);
    assert.equal(dbFailure({ code: "23514" }, "x", "fb").status, 400);
    assert.equal(dbFailure({ code: "23503" }, "x", "fb").status, 409);
    assert.equal(dbFailure({ code: "23505" }, "x", "fb").message, "This already exists.");
    assert.deepEqual(dbFailure(null, "x", "Couldn't send the booking."), { message: "Couldn't send the booking.", status: 500 });
    assert.equal(logs.length, 6);
  } finally {
    console.error = orig;
  }
});
