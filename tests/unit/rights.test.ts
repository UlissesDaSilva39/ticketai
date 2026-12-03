import { test } from "node:test";
import assert from "node:assert/strict";
import { checkShares, cleanIsrc, cleanIswc, safeHttps, showIsrc, showIswc, submitBlockers, totalPct } from "../../lib/rights/core";

test("ISWC and ISRC are cleaned and checked", () => {
  assert.equal(cleanIswc("T-123.456.789-0"), "T1234567890");
  assert.equal(cleanIswc(""), null);
  assert.equal(cleanIswc("12345"), false);
  assert.equal(cleanIsrc("gb-abc-26-00001"), "GBABC2600001");
  assert.equal(cleanIsrc("GB-ABC-26-0001"), false);
  assert.equal(showIswc("T1234567890"), "T-123.456.789-0");
  assert.equal(showIsrc("GBABC2600001"), "GB-ABC-26-00001");
});

test("splits: roles per kind, sensible shares, totals", () => {
  const ok = checkShares("work", [{ party_name: "Maya", role: "writer", share_pct: 60 }, { party_name: "Ulisses", username: "@uli", role: "composer", share_pct: "40" }]);
  assert.ok("shares" in ok && ok.shares[1].username === "uli");
  assert.ok("error" in checkShares("work", [{ party_name: "Maya", role: "master_owner", share_pct: 100 }]));
  assert.ok("error" in checkShares("recording", [{ party_name: "Maya", role: "master_owner", share_pct: 0 }]));
  assert.ok("error" in checkShares("work", [{ party_name: "", role: "writer", share_pct: 100 }]));
  assert.ok("error" in checkShares("work", [{ party_name: "Maya", role: "writer", share_pct: 100, ipi: "12" }]));
  assert.equal(totalPct([{ share_pct: 33.33 }, { share_pct: "33.33" }, { share_pct: 33.34 }]), 100);
});

test("submit needs 100%, evidence and no dispute", () => {
  assert.deepEqual(submitBlockers({ status: "draft", disputed: false }, [{ share_pct: 100 }], 1), []);
  assert.equal(submitBlockers({ status: "draft", disputed: false }, [{ share_pct: 90 }], 1).length, 1);
  assert.equal(submitBlockers({ status: "draft", disputed: true }, [{ share_pct: 100 }], 0).length, 2);
  assert.equal(safeHttps("http://x.com"), null);
  assert.equal(safeHttps("https://user:pw@x.com"), null);
  assert.ok(safeHttps("https://drive.example.com/file"));
});
