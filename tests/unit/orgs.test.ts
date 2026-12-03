import { test } from "node:test";
import assert from "node:assert/strict";
import { can, canChangeMember, slugify } from "../../lib/orgs/core";
import { FEATURES } from "../../lib/entitlements/catalog";

test("what each role can do", () => {
  assert.ok(can("viewer", "view") && !can("viewer", "edit"));
  assert.ok(can("member", "edit") && !can("member", "manage_team"));
  assert.ok(can("admin", "manage_team") && !can("admin", "delete_org") && !can("admin", "transfer"));
  assert.ok(can("owner", "delete_org") && can("owner", "transfer"));
  assert.ok(!can(null, "view"));
});

test("admins can't touch owners or create owners; members can't manage", () => {
  assert.ok(canChangeMember("admin", "member", "viewer"));
  assert.ok(!canChangeMember("admin", "owner", "member"));
  assert.ok(!canChangeMember("admin", "member", "owner"));
  assert.ok(canChangeMember("owner", "admin", "owner"));
  assert.ok(!canChangeMember("member", "viewer", null));
});

test("slugs", () => {
  assert.equal(slugify("Peckham Sound Records Ltd."), "peckham-sound-records-ltd");
  assert.equal(slugify("Drum & Bass Collective"), "drum-and-bass-collective");
  assert.match(slugify("X"), /^x-[a-z0-9]{1,4}$/);
});

test("plan limits for organisations", () => {
  assert.deepEqual(FEATURES.orgs_owned.values, { free: 1, pro: 3, premium: 10 });
  assert.deepEqual(FEATURES.team_seats.values, { free: 3, pro: 10, premium: 50 });
});
