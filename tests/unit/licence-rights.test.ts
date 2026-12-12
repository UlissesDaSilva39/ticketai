import { test } from "node:test";
import assert from "node:assert/strict";
import { AGREEMENT_VERSION, buildAgreement } from "../../lib/licensing/agreement";
import { RIGHTS_REASONS, checkReport, reasonLabel, targetHref } from "../../lib/reports/catalog";

const text = buildAgreement({ licenceType: "creator", trackTitle: "Lagos Lights", artistName: "Kofi Mensah", isrc: null, composer: "Kofi Mensah", publisher: null, licensorName: "Kofi Mensah", licenseeName: "Jane Smith", projectTitle: "My travel vlog", licenceFeePence: 2900, effectiveDate: "2026-12-12", feeRate: 0.1 });

test("agreement v1.1: GRID as payment agent, instant-download consent, rights-problem process", () => {
  assert.equal(AGREEMENT_VERSION, "GRID-SML-1.1");
  assert.match(text, /GRID STANDARD MUSIC LICENCE \(GRID-SML-1\.1\)/);
  assert.match(text, /1\.3 GRID Music Ltd \("GRID"\) runs the platform and acts as the Licensor's agent to collect payment, which is processed by Stripe\./);
  assert.match(text, /4\.4 Digital delivery: .*14-day right to cancel ends once the download is available/);
  assert.match(text, /7\.4 Rights problems: anyone can report .* GRID may pause the Track .* refund the Licensee in full \(including the GRID service fee\), and the Licensor must repay the Licence Fee/);
  // the clauses that were there stay
  for (const c of ["3.1", "4.3", "6.1", "7.3", "8.2", "10.3"]) assert.ok(text.includes(`\n${c} `), `clause ${c} still present`);
});

test("rights reports on licensed tracks", () => {
  assert.deepEqual([...RIGHTS_REASONS], ["rights_owner", "rights_sample", "rights_exclusive", "other"]);
  assert.equal(reasonLabel("rights_sample"), "It uses my sample without permission");
  assert.equal(targetHref("licence", "abc"), "/licensing/deal/abc");
  const ok = checkReport({ targetType: "licence", targetId: "d0000000-0000-4000-8000-000000000001", reason: "rights_sample", details: "Drum loop at 0:12 is from my pack" });
  assert.ok(!("error" in ok));
  assert.ok("error" in checkReport({ targetType: "licence", targetId: "x1", reason: "spam", details: "this is spam spam" }), "only rights reasons for licences");
  assert.ok("error" in checkReport({ targetType: "licence", targetId: "x1", reason: "rights_owner", details: "mine" }), "needs some detail");
  assert.ok(!("error" in checkReport({ targetType: "post", targetId: "x1", reason: "spam" })), "other reports work as before");
});
