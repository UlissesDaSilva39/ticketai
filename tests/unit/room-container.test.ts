import { test } from "node:test";
import assert from "node:assert/strict";
import { counterShares, describeChange, diffShares, inviteShares, merchRuleFor, parseSplitCsv, pctText, type ShareLite } from "../../lib/writers/room-core";
import { splitPence } from "../../lib/writers/licensing";

const M = "m", K = "k", A = "a";
const base: ShareLite[] = [{ userId: M, role: "composer", pct: 75 }, { userId: K, role: "producer", pct: 25 }];

test("invite with a %: it comes out of the inviter's share and still adds up to 100", () => {
  const r = inviteShares(base, M, A, "topliner", 30);
  assert.ok("shares" in r);
  assert.deepEqual(r.shares.map((s) => [s.userId, s.pct]), [[M, 45], [K, 25], [A, 30]]);
  assert.match((inviteShares(base, K, A, "topliner", 25) as { error: string }).error, /up to 24\.99%/);
  assert.match((inviteShares(base, A, "z", "topliner", 10) as { error: string }).error, /not on the split/);
  assert.match((inviteShares(base, M, K, "topliner", 10) as { error: string }).error, /already on/);
  assert.ok("error" in inviteShares(base, M, A, "topliner", 0));
  assert.ok("error" in inviteShares(base, M, A, "topliner", 10.001));
  const fine = inviteShares(base, M, A, "topliner", 12.5);
  assert.ok("shares" in fine && fine.shares[0].pct === 62.5);
});

test("a suggested %: the difference comes from (or goes back to) the proposer", () => {
  const offer = (inviteShares(base, M, A, "topliner", 30) as { shares: ShareLite[] }).shares;
  const up = counterShares(offer, M, A, 35);
  assert.ok("shares" in up);
  assert.deepEqual(up.shares.map((s) => s.pct), [40, 25, 35]);
  const down = counterShares(offer, M, A, 20);
  assert.ok("shares" in down && down.shares[0].pct === 55);
  assert.match((counterShares(offer, M, A, 75) as { error: string }).error, /nothing/);
  assert.ok("error" in counterShares(offer, "nobody", A, 35));
});

test("split history: what changed between versions", () => {
  assert.deepEqual(diffShares(null, [{ userId: M, pct: 75 }]), [{ userId: M, from: null, to: 75, roleTo: undefined }]);
  const ch = diffShares([{ userId: M, pct: 75 }, { userId: K, pct: 25 }, { userId: "t", pct: 0.01 }].slice(0, 2), [{ userId: M, pct: 45 }, { userId: K, pct: 25 }, { userId: A, pct: 30 }]);
  assert.deepEqual(ch.map((c) => describeChange(c, c.userId)), ["m 75% → 45%", "a joined at 30%"]);
  const gone = diffShares([{ userId: M, pct: 50 }, { userId: K, pct: 50 }], [{ userId: M, pct: 100 }]);
  assert.deepEqual(gone.map((c) => describeChange(c, c.userId)), ["m 50% → 100%", "k removed (was 50%)"]);
  assert.equal(describeChange({ userId: M, from: null, to: 75 }, "Maya Okafor", true), "Maya Okafor 75%");
  assert.equal(pctText(12.5), "12.5%");
  assert.equal(pctText(33.33), "33.33%");
});

test("import: reads name, role, share lines in any common format", () => {
  const ok = parseSplitCsv("Name;Share;Role\nMaya Okafor;45%;composer\n@kofim;25;producer\nAmara Osei;30;topline");
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.rows.map((r) => [r.who, r.role, r.pct]), [["Maya Okafor", "composer", 45], ["@kofim", "producer", 25], ["Amara Osei", "topliner", 30]]);
  const noHeader = parseSplitCsv("Maya Okafor, writer, 60\nKofi Mensah\tproducer\t40");
  assert.deepEqual(noHeader.rows.map((r) => r.role), ["composer", "producer"]);
  assert.match(parseSplitCsv("Maya, composer, 60\nKofi, producer, 30").errors.join(), /90%/);
  assert.match(parseSplitCsv("Maya, composer, lots").errors.join(), /isn't a share/);
  assert.match(parseSplitCsv("").errors.join(), /at least one line/);
});

test("merch: shared only while sharing is on, with a signed split the seller is on", () => {
  const periods = [{ listing_id: "L", song_id: "S", starts_at: "2026-06-01T00:00:00Z", ends_at: "2026-08-01T00:00:00Z" }];
  const sheets = [
    { id: "v1", song_id: "S", locked_at: "2026-05-01T00:00:00Z", shares: [{ userId: M, pct: 75 }, { userId: K, pct: 25 }] },
    { id: "v2", song_id: "S", locked_at: "2026-07-01T00:00:00Z", shares: [{ userId: M, pct: 45 }, { userId: K, pct: 25 }, { userId: A, pct: 30 }] },
  ];
  const at = (paid_at: string, sellerId = M) => merchRuleFor({ listing_id: "L", paid_at, sellerId }, periods, sheets)?.id ?? null;
  assert.equal(at("2026-05-15T00:00:00Z"), null); // before sharing was on
  assert.equal(at("2026-06-15T00:00:00Z"), "v1"); // split in force then
  assert.equal(at("2026-07-15T00:00:00Z"), "v2");
  assert.equal(at("2026-08-15T00:00:00Z"), null); // sharing turned off
  assert.equal(at("2026-06-15T00:00:00Z", "outsider"), null); // seller not on the split: keeps it
  assert.equal(merchRuleFor({ listing_id: "L", paid_at: "2026-06-15T00:00:00Z", sellerId: M }, periods, []), null); // no signed split
  const pay = splitPence(2501, sheets[1].shares, M);
  assert.equal([...pay.values()].reduce((a, b) => a + b, 0), 2501);
  assert.equal(pay.get(A), 750);
});
