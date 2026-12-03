// Insights rules. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { pctChange, pickPeriod, summarise, summaryCsv, type RawEvent } from "../../lib/insights/stats";
import { parseSpotifyArtist, parseYouTube } from "../../lib/insights/platforms";

const now = new Date("2026-12-03T12:00:00Z");
const ev = (daysAgo: number, type: string, extra: Partial<RawEvent> = {}): RawEvent => ({ type, created_at: new Date(now.getTime() - daysAgo * 86400000).toISOString(), label: null, referrer: null, visitor_hash: `v${daysAgo}`, ...extra });

test("periods are limited by the plan", () => {
  assert.equal(pickPeriod("90", 28), 28, "free can't see 90 days");
  assert.equal(pickPeriod("90", 730), 90);
  assert.equal(pickPeriod("13", 730), 28, "unknown period falls back to 28");
  assert.equal(pickPeriod(undefined, 730), 28);
});

test("this period vs the one before", () => {
  const rows = [ev(1, "view"), ev(2, "view"), ev(2, "view", { visitor_hash: "v1" }), ev(3, "click", { label: "Spotify" }), ev(10, "view"), ev(40, "view")];
  const s = summarise(rows, 7, now);
  assert.deepEqual(s.current, { views: 3, visitors: 2, clicks: 1, ctr: 33.3 });
  assert.equal(s.previous.views, 1);
  assert.equal(s.change.views, 200);
  assert.equal(s.change.clicks, null, "nothing before to compare");
  assert.equal(s.series.length, 7);
  assert.deepEqual(s.topLinks, [{ name: "Spotify", count: 1 }]);
  assert.deepEqual(s.sources, [{ name: "Direct or apps", count: 3 }]);
  assert.equal(pctChange(50, 100), -50);
});

test("CSV export is safe in spreadsheets", () => {
  const s = summarise([ev(1, "click", { label: "=HYPERLINK(\"x\")" }), ev(1, "view", { referrer: "instagram.com" })], 7, now);
  const csv = summaryCsv(s);
  assert.match(csv, /^date,visits,link_clicks\n/);
  assert.match(csv, /"'=HYPERLINK\(""x""\)",1/);
  assert.match(csv, /"instagram.com",1/);
});

test("YouTube and Spotify links from a profile", () => {
  assert.deepEqual(parseYouTube("https://www.youtube.com/@mayaokafor"), { handle: "mayaokafor" });
  assert.deepEqual(parseYouTube("@mayaokafor"), { handle: "mayaokafor" });
  assert.deepEqual(parseYouTube("https://youtube.com/channel/UCabcdefghijklmnopqrstuv"), { id: "UCabcdefghijklmnopqrstuv" });
  assert.equal(parseYouTube("not a channel at all!"), null);
  assert.equal(parseSpotifyArtist("https://open.spotify.com/artist/0TnOYISbd1XYRBk9myaseg?si=x"), "0TnOYISbd1XYRBk9myaseg");
  assert.equal(parseSpotifyArtist("https://open.spotify.com/intl-pt/artist/0TnOYISbd1XYRBk9myaseg"), "0TnOYISbd1XYRBk9myaseg");
  assert.equal(parseSpotifyArtist("spotify:artist:0TnOYISbd1XYRBk9myaseg"), "0TnOYISbd1XYRBk9myaseg");
  assert.equal(parseSpotifyArtist("https://open.spotify.com/track/0TnOYISbd1XYRBk9myaseg"), null, "a track isn't an artist");
});
