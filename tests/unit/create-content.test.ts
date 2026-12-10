import { test } from "node:test";
import assert from "node:assert/strict";
import { bestWindow, credit, fit, milestones, plainCaptions, xIntent, type Facts } from "../../lib/create/core";

const facts: Facts = {
  template: "finished",
  title: "Lagos Nights",
  artist: "Maya Okafor",
  collaborators: [{ name: "Kofi Mensah", handles: { instagram: "kofi.beats", x: "kofibeats" } }, { name: "Amara Osei", handles: {} }],
  bpm: 104,
  key: "A minor",
  genre: "Afrobeats",
};

test("captions: real facts only, credit by name unless tagging is allowed", () => {
  const c = plainCaptions(facts);
  assert.match(c.instagram, /^Just finished “Lagos Nights” with @kofi\.beats and Amara Osei\. 104 BPM, A minor\. Made in the GRID Compose Room\. Coming soon\. Link in bio\./);
  assert.match(c.instagram, /#afrobeats #newmusic/);
  assert.match(c.grid, /with Kofi Mensah and Amara Osei/); // no @handles on GRID
  assert.doesNotMatch(c.grid, /#|Link in bio/);
  assert.match(c.x, /with @kofibeats and Amara Osei/);
  assert.ok(c.x.length <= 280 && !/https?:/.test(c.x) && !/#/.test(c.x));
  assert.match(c.tiktok, /#musicproducer/);
  assert.equal(credit({ ...facts, collaborators: [] }, "instagram"), "");
});

test("captions: each moment", () => {
  assert.match(plainCaptions({ ...facts, template: "stems", part: "Drums" }).grid, /^Behind the stems of “Lagos Nights”: the drums on its own\./);
  assert.match(plainCaptions({ ...facts, template: "drop", title: "Lagos Nights tee", price: "£25.00", collaborators: [] }).instagram, /^New drop: Lagos Nights tee, £25\.00\. Out now on GRID\. Link in bio\./);
  assert.match(plainCaptions({ ...facts, template: "milestone", milestone: "My first sale" }).grid, /^My first sale on GRID\./);
  assert.match(plainCaptions({ ...facts, template: "collab", looking: "a vocalist" }).grid, /^Looking for a vocalist for “Lagos Nights”\. 104 BPM, A minor\. Message me on GRID\./);
});

test("fit and X link: never over the limit", () => {
  const long = "word ".repeat(100);
  assert.ok(fit(long, 280).length <= 280 && fit(long, 280).endsWith("…"));
  assert.equal(fit("short", 280), "short");
  const u = xIntent(long);
  assert.ok(u.startsWith("https://x.com/intent/post?text="));
  assert.ok(decodeURIComponent(u.split("text=")[1]).length <= 280);
});

test("best part: the loudest window", () => {
  const lv = [0.1, 0.1, 0.2, 0.9, 1, 0.95, 0.9, 0.2, 0.1, 0.1];
  assert.equal(bestWindow(lv, 2, 8), 6); // levels 3..6 (2s each) start at 6s
  assert.equal(bestWindow([0.5, 0.5], 2, 20), 0);
  // A short loud section inside a longer window: the window is centred on it.
  const flat = [...Array(10).fill(0.1), ...Array(6).fill(1), ...Array(10).fill(0.1)];
  assert.equal(bestWindow(flat, 1, 10), 8);
});

test("milestones: biggest new one of each kind, once", () => {
  assert.deepEqual(milestones({ sales: 12, followers: 150 }, new Set()), [{ key: "sales_10", label: "10 sales" }, { key: "followers_100", label: "100 followers" }]);
  assert.deepEqual(milestones({ sales: 1, followers: 0 }, new Set()), [{ key: "sales_1", label: "My first sale" }]);
  assert.deepEqual(milestones({ sales: 12, followers: 150 }, new Set(["sales_1", "sales_10", "followers_100"])), []);
});
