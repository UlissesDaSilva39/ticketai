// Royalty statement reading. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSource, guessMapping, missingMoney, parseAmount, parseCsv, parsePeriod, readStatement, songKey } from "../../lib/royalties/parse";

const DISTROKID = `Reporting Date,Sale Month,Store,Artist,Title,ISRC,UPC,Quantity,Team Percentage,Song/Album,Country of Sale,Songwriter Royalties Withheld,Earnings (USD)
2026-11-05,2026-09,Spotify,Maya Okafor,Lagos Nights,GBXYZ2600001,123,10234,100,Song,GB,0,38.214
2026-11-05,2026-09,Apple Music,Maya Okafor,Lagos Nights,GBXYZ2600001,123,1200,100,Song,US,0,9.6
2026-11-05,2026-10,Spotify,Maya Okafor,"Sunday, Slowly",GBXYZ2600002,123,5000,100,Song,GB,0,18.5`;

const TUNECORE = `Sales Period,Posted Date,Store Name,Country Of Sale,Artist,Release Type,Release Title,Song Title,Label,UPC,Optional UPC,TC Song ID,Optional ISRC,Sales Type,# Units Sold,Per Unit Price,Net Sales,Net Sales Currency,Exchange Rate,Total Earned,Currency
Oct 2026,2026-11-20,Spotify,GB,Maya,Single,Lagos Nights,Lagos Nights,,1,,9,GBXYZ2600001,Streaming,800,0.003,2.40,USD,0.79,1.90,GBP`;

const PRS = `Distribution,Work Title,Tunecode,Use,Territory,Performances,Amount (GBP)
April 2026,LAGOS NIGHTS,123456AB,Online,UK,5000,12.40`;

const PPL = `Recording Title;ISRC;Period;Royalty
Lagos Nights;GBXYZ2600001;2026-06;"7,50"`;

test("reads CSV with quotes, commas and semicolons", () => {
  const rows = parseCsv(DISTROKID);
  assert.equal(rows.length, 4);
  assert.equal(rows[3][4], "Sunday, Slowly");
  assert.deepEqual(parseCsv('a,b\n"x ""y""",1\r\n'), [["a", "b"], ['x "y"', "1"]]);
  assert.deepEqual(parseCsv(PPL)[1], ["Lagos Nights", "GBXYZ2600001", "2026-06", "7,50"]);
});

test("recognises each service", () => {
  assert.equal(detectSource(parseCsv(DISTROKID)[0]), "distrokid");
  assert.equal(detectSource(parseCsv(TUNECORE)[0]), "tunecore");
  assert.equal(detectSource(parseCsv(PRS)[0]), "prs");
  assert.equal(detectSource(parseCsv(PPL)[0]), "ppl");
  assert.equal(detectSource(["Foo", "Bar"]), "other");
});

test("finds the right columns", () => {
  const d = guessMapping(parseCsv(DISTROKID)[0]);
  assert.equal(d.amount, "Earnings (USD)");
  assert.equal(d.title, "Title");
  assert.equal(d.period, "Sale Month");
  assert.equal(d.store, "Store");
  assert.equal(d.quantity, "Quantity");
  const t = guessMapping(parseCsv(TUNECORE)[0]);
  assert.equal(t.amount, "Total Earned");
  assert.equal(t.title, "Song Title");
  assert.equal(t.currency, "Currency");
});

test("amounts and periods in common formats", () => {
  assert.equal(parseAmount("$1,234.56"), 1234.56);
  assert.equal(parseAmount("(1.00)"), -1);
  assert.equal(parseAmount("1.234,56"), 1234.56);
  assert.equal(parseAmount("7,50"), 7.5);
  assert.equal(parseAmount("£0.0042"), 0.0042);
  assert.ok(Number.isNaN(parseAmount("n/a")));
  assert.equal(parsePeriod("2026-09"), "2026-09-01");
  assert.equal(parsePeriod("15/10/2026"), "2026-10-01");
  assert.equal(parsePeriod("Oct 2026"), "2026-10-01");
  assert.equal(parsePeriod("April 2026 Distribution"), "2026-04-01");
  assert.equal(parsePeriod("Q3 2026"), "2026-07-01");
  assert.equal(parsePeriod("rubbish"), null);
});

test("converts to pounds and totals the statement", () => {
  const d = readStatement(DISTROKID);
  assert.equal(d.lines.length, 3);
  assert.equal(d.lines[0].currency, "USD");
  assert.equal(d.lines[0].amount_gbp, Math.round(38.214 * 0.79 * 1e6) / 1e6);
  assert.equal(d.period_start, "2026-09-01");
  assert.equal(d.period_end, "2026-10-01");
  const custom = readStatement(DISTROKID, { fx: { USD: 0.8 } });
  assert.ok(Math.abs(custom.total_gbp - (38.214 + 9.6 + 18.5) * 0.8) < 1e-6, "member's own exchange rate used");
  const tc = readStatement(TUNECORE);
  assert.equal(tc.lines[0].currency, "GBP", "per-row currency column wins");
  assert.equal(tc.lines[0].amount_gbp, 1.9);
  const ppl = readStatement(PPL);
  assert.equal(ppl.lines[0].amount_gbp, 7.5);
  const bad = readStatement("Title,Amount\nA,n/a\nB,2", { fallbackPeriod: "2026-01-01" });
  assert.equal(bad.lines.length, 1);
  assert.equal(bad.skipped, 1);
  assert.throws(() => readStatement("Foo,Bar\n1,2"), /track title and the amount/);
});

test("money you may be missing", () => {
  const items = missingMoney({ sources: new Set(["distrokid"]), distributorTracks: ["Lagos Nights", "Sunday, Slowly", "Lagos Nights (Remix)"], prsTracks: [], splitTitles: ["lagos nights"] });
  assert.deepEqual(items.map((i) => i.id), ["prs", "ppl", "splits"]);
  assert.match(items[2].title, /^1 song has no split sheet/);
  const withPrs = missingMoney({ sources: new Set(["distrokid", "prs", "ppl"]), distributorTracks: ["Lagos Nights", "Sunday, Slowly"], prsTracks: ["LAGOS NIGHTS"], splitTitles: ["Lagos Nights", "Sunday Slowly"] });
  assert.deepEqual(withPrs.map((i) => i.id), ["prs-works"]);
  assert.match(withPrs[0].detail, /Sunday, Slowly/);
  assert.deepEqual(missingMoney({ sources: new Set(), distributorTracks: [], prsTracks: [], splitTitles: [] }), []);
  assert.equal(songKey("Lagos Nights (feat. Kofi) - Club Remix"), "lagos nights");
});

import { last12Months, summariseRoyalties } from "../../lib/royalties/summary";

test("12-month summary by type, best month, tops", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  assert.deepEqual([last12Months(now)[0], last12Months(now)[11]], ["2026-01-01", "2026-12-01"]);
  const s = summariseRoyalties([
    { period: "2026-11-01", category: "streaming", title: "Lagos Nights", source: "distrokid", store: "Spotify", amount_gbp: 30 },
    { period: "2026-11-01", category: "songwriting", title: "LAGOS NIGHTS", source: "prs", store: null, amount_gbp: 12.4 },
    { period: "2026-10-01", category: "grid", title: "Drum kit", source: "grid", store: "GRID Marketplace", amount_gbp: 19 },
    { period: "2025-06-01", category: "streaming", title: "Old song", source: "distrokid", store: "Spotify", amount_gbp: 5 },
  ], now);
  assert.equal(s.months.length, 12);
  assert.equal(s.months[10].streaming, 30);
  assert.equal(s.months[10].songwriting, 12.4);
  assert.ok(Math.abs(s.ytd - 61.4) < 1e-9);
  assert.ok(Math.abs(s.last12 - 61.4) < 1e-9, "older lines not in the 12 months");
  assert.ok(Math.abs(s.all - 66.4) < 1e-9);
  assert.deepEqual(s.best, { month: "2026-11-01", amount: 42.4 });
  assert.equal(s.topTracks[0].name, "Lagos Nights");
  assert.ok(Math.abs(s.topTracks[0].amount - 42.4) < 1e-9, "PRS line in capitals is the same song");
  assert.ok(s.topSources.some((x) => x.name === "PRS for Music"), "source shown by name");
  assert.equal(s.topSources[0].name, "Spotify");
  assert.equal(summariseRoyalties([], now).best, null);
});
