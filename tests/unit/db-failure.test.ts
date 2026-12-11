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

test("dbFailure names the missing link when the caller knows it", () => {
  const orig = console.error;
  console.error = () => {};
  try {
    const fk = (col: string) => ({ code: "23503", message: `insert or update on table "service_quotes" violates foreign key constraint "service_quotes_${col}_fkey"`, details: `Key (${col})=(0000) is not present in table "users".` });
    const links = { buyer_id: "Maya Okafor's account isn't active yet, so they can't receive booking offers.", listing_id: "This service was removed." };
    assert.deepEqual(dbFailure(fk("buyer_id"), "t", "x", links), { message: links.buyer_id, status: 409 });
    assert.deepEqual(dbFailure(fk("listing_id"), "t", "x", links), { message: links.listing_id, status: 409 });
    assert.equal(dbFailure(fk("seller_id"), "t", "x", links).message, "Something this needs no longer exists. Refresh the page and try again.");
    assert.equal(dbFailure(fk("buyer_id"), "t", "x").status, 409);
  } finally {
    console.error = orig;
  }
});
