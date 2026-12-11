import { test } from "node:test";
import assert from "node:assert/strict";
import { OWN_ACCOUNT_INACTIVE, inactiveAccount } from "../../lib/security/accounts";

test("inactive-account messages are clear and name the person, never an email", () => {
  assert.equal(inactiveAccount("Maya Okafor", "booking offers"), "Maya Okafor's account isn't active yet, so they can't receive booking offers. Try another member, or ask them to log in to GRID first.");
  assert.match(OWN_ACCOUNT_INACTIVE, /Log out, log back in/);
});
