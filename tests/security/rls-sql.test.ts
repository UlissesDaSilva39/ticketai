// Static safety checks for the database security scripts. Run: npm run test:security
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hardening = readFileSync("supabase/security/02_rls_hardening.sql", "utf8").replace(/--.*$/gm, "");
const audit = readFileSync("supabase/security/01_rls_audit.sql", "utf8").replace(/--.*$/gm, "");

test("hardening script never drops or deletes anything", () => {
  assert.doesNotMatch(hardening, /\bdrop\s+(table|policy|schema|function\s+(?!pg_temp))/i);
  assert.doesNotMatch(hardening, /\bdelete\s+from\b/i);
  assert.doesNotMatch(hardening, /\btruncate\s+(table\s+)?public\./i);
  assert.doesNotMatch(hardening, /\bdisable\s+row\s+level\s+security/i);
});

test("hardening script only adds a policy when none exists for that action", () => {
  assert.match(hardening, /if pg_temp\.has_policy\(t, command\) then/);
  assert.ok(!/create policy(?![^;]*%I)/i.test(hardening), "every create policy goes through add_policy()");
});

test("every table is checked to exist before it is changed", () => {
  for (const t of ["profiles", "tracks", "conversations", "messages"]) {
    assert.match(hardening, new RegExp(`to_regclass\\('public\\.${t}'\\) is not null`), t);
    assert.match(hardening, new RegExp(`alter table public\\.${t} enable row level security`), t);
  }
});

test("owner checks use auth.uid() and messages stay private to the conversation", () => {
  assert.match(hardening, /auth\.uid\(\) = id/);
  assert.match(hardening, /auth\.uid\(\) in \(c\.participant_a, c\.participant_b\)/);
  assert.match(hardening, /revoke insert, update, delete, truncate on public\.%I from anon/);
});

test("audit script is read-only", () => {
  // No statement may start with a command that changes anything.
  assert.doesNotMatch(audit, /(^|;)\s*(insert|update|delete|alter|create|drop|grant|revoke|truncate)\b/im);
});
