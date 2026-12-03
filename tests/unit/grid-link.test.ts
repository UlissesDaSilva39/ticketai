// GRID Link rules. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { ctr, dailySeries, isBot, platformOf, profileLink, referrerHost, safeUrl, visitorHash } from "../../lib/link/core";
import { isPublicPath } from "../../lib/access";
import { defaultsFor } from "../../lib/entitlements/catalog";

test("only real web links are accepted", () => {
  assert.equal(safeUrl("open.spotify.com/artist/abc"), "https://open.spotify.com/artist/abc");
  assert.equal(safeUrl("https://youtu.be/xyz"), "https://youtu.be/xyz");
  for (const bad of ["javascript:alert(1)", "data:text/html,hi", "https://user:pw@evil.com", "ftp://x.com", "https://localhost", "not a url", "", 42])
    assert.equal(safeUrl(bad), null, String(bad));
  assert.equal(safeUrl("https://x.com/" + "a".repeat(600)), null);
});

test("platforms are recognised from the link", () => {
  assert.equal(platformOf("https://open.spotify.com/track/1")?.name, "Spotify");
  assert.equal(platformOf("https://www.youtube.com/watch?v=1")?.name, "YouTube");
  assert.equal(platformOf("https://youtu.be/1")?.name, "YouTube");
  assert.equal(platformOf("https://artist.bandcamp.com")?.name, "Bandcamp");
  assert.equal(platformOf("https://notspotify.com"), null);
  assert.equal(profileLink("@maya", "https://instagram.com/"), "https://instagram.com/maya");
  assert.equal(profileLink("https://open.spotify.com/artist/9", "x"), "https://open.spotify.com/artist/9");
  assert.equal(profileLink(null, "x"), null);
});

test("stats privacy: referrer host only, daily hash, bots skipped", () => {
  assert.equal(referrerHost("https://l.instagram.com/?u=secret"), "instagram.com");
  assert.equal(referrerHost("https://grid.app/x", "grid.app"), null);
  assert.equal(referrerHost("nonsense"), null);
  const a = visitorHash("1.2.3.4", "UA", "p1", "2026-12-03");
  assert.equal(a, visitorHash("1.2.3.4", "UA", "p1", "2026-12-03"));
  assert.notEqual(a, visitorHash("1.2.3.4", "UA", "p1", "2026-12-04"), "changes every day");
  assert.ok(!a.includes("1.2.3.4"));
  assert.ok(isBot("facebookexternalhit/1.1") && isBot("WhatsApp/2") && isBot(null));
  assert.ok(!isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Instagram 300.0"));
});

test("daily chart fills missing days and counts views and clicks", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  const s = dailySeries([{ created_at: "2026-12-03T09:00:00Z", type: "view" }, { created_at: "2026-12-03T10:00:00Z", type: "click" }, { created_at: "2026-12-01T10:00:00Z", type: "view" }, { created_at: "2026-10-01T10:00:00Z", type: "view" }], 7, now);
  assert.equal(s.length, 7);
  assert.deepEqual(s.at(-1), { day: "2026-12-03", views: 1, clicks: 1 });
  assert.equal(s.find((d) => d.day === "2026-12-01")?.views, 1);
  assert.equal(s.reduce((n, d) => n + d.views, 0), 2, "old rows ignored");
  assert.equal(ctr(200, 37), 18.5);
  assert.equal(ctr(0, 5), 0);
});

test("public pages: /@user and /link/user are public, the editor isn't", () => {
  assert.ok(isPublicPath("/@mayao"));
  assert.ok(isPublicPath("/link/mayao"));
  assert.ok(!isPublicPath("/link"));
  assert.ok(!isPublicPath("/@mayao/edit"));
});

test("plans: AI and badge removal are Pro, fan export is Premium", () => {
  assert.equal(defaultsFor("free").link_ai, false);
  assert.equal(defaultsFor("pro").link_ai, true);
  assert.equal(defaultsFor("pro").link_hide_badge, true);
  assert.equal(defaultsFor("pro").fan_email_export, false);
  assert.equal(defaultsFor("premium").fan_email_export, true);
  assert.equal(defaultsFor("free").insights_days, 28);
});
