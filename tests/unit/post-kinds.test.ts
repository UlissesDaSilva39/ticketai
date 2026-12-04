import { test } from "node:test";
import assert from "node:assert/strict";
import { checkExtras, ctaFor, embedFor, mentionsIn, pieces, safeCtaUrl, tagsIn } from "../../lib/posts/kinds";

test("spotify, youtube and soundcloud links become players", () => {
  assert.equal(embedFor("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=x")?.src, "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC");
  assert.equal(embedFor("https://open.spotify.com/intl-de/album/1A2GTWGtFfWp7KSQTwWOyo")?.src, "https://open.spotify.com/embed/album/1A2GTWGtFfWp7KSQTwWOyo");
  assert.equal(embedFor("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1")?.src, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(embedFor("https://youtu.be/dQw4w9WgXcQ")?.src, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(embedFor("https://youtube.com/shorts/dQw4w9WgXcQ")?.provider, "YouTube");
  assert.match(embedFor("https://soundcloud.com/maya/lagos-lights")!.src, /^https:\/\/w\.soundcloud\.com\/player\/\?url=https%3A%2F%2Fsoundcloud\.com%2Fmaya%2Flagos-lights/);
});
test("anything else is refused", () => {
  for (const bad of ["http://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "https://evil.com/track/x", "javascript:alert(1)", "https://open.spotify.com.evil.com/track/4uLU6hMCjMI75M1A2tKUQC", "https://www.youtube.com/watch?v=<script>", "https://soundcloud.com/", 42])
    assert.equal(embedFor(bad), null, String(bad));
});
test("button links: https or GRID pages only", () => {
  assert.equal(safeCtaUrl("https://shop.example.com/x"), "https://shop.example.com/x");
  assert.equal(safeCtaUrl("/events/abc"), "/events/abc");
  for (const bad of ["javascript:alert(1)", "http://x.com", "//evil.com", "/\\evil.com", "data:text/html,x", "https://user:pw@x.com"]) assert.equal(safeCtaUrl(bad), null, bad);
});
test("tags and mentions", () => {
  assert.deepEqual(tagsIn("New single #Afrobeats #newmusic #afrobeats & #1"), ["afrobeats", "newmusic"]);
  assert.deepEqual(mentionsIn("prod. @kofi.beats with @Maya_O and email a@b.com."), ["kofi.beats", "maya_o"]);
  assert.deepEqual(pieces("Hi @kofi #afro!"), [{ kind: "text", text: "Hi " }, { kind: "mention", text: "kofi" }, { kind: "text", text: " " }, { kind: "tag", text: "afro" }, { kind: "text", text: "!" }]);
  assert.equal(pieces("a@b.com").filter((p) => p.kind === "mention").length, 0);
});
test("checkExtras", () => {
  const r = checkExtras({ post_type: "release", link_url: "https://youtu.be/dQw4w9WgXcQ", cta_kind: "listen", credits: "prod. Kofi", tags: ["afrobeats"] }, "out now #newmusic");
  assert.ok("cols" in r);
  if ("cols" in r) {
    assert.equal(r.cols.post_type, "release");
    assert.equal(r.cols.cta_url, "https://youtu.be/dQw4w9WgXcQ");
    assert.deepEqual(r.cols.tags, ["afrobeats", "newmusic"]);
  }
  assert.ok("error" in checkExtras({ link_url: "https://evil.com/x" }, ""));
  assert.ok("error" in checkExtras({ cta_kind: "buy", cta_url: "javascript:alert(1)" }, ""));
  const u = checkExtras({ post_type: "nonsense", credits: "x", release_date: "2026-01-01" }, "");
  assert.ok("cols" in u && u.cols.post_type === "update" && u.cols.credits === null && u.cols.release_date === null);
});
test("feed button", () => {
  assert.deepEqual(ctaFor({ post_type: "gig", event_id: "0f8fad5b-d9cb-469f-a165-70867728950e" }), { label: "Get tickets", href: "/events/0f8fad5b-d9cb-469f-a165-70867728950e", external: false });
  assert.equal(ctaFor({ cta_kind: "buy", cta_url: "javascript:alert(1)" }), null);
  assert.equal(ctaFor({ cta_kind: "listen", cta_url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC" })?.label, "Listen on Spotify");
  assert.equal(ctaFor({}), null);
});

import { checkPollAndLooking, pollResults, serviceCategoriesFor } from "../../lib/posts/kinds";
test("polls: 2-4 different options, 1/3/7 days", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  const ok = checkPollAndLooking({ poll_options: ["A", " B ", "C"], poll_days: 7 }, "poll", now);
  assert.ok("cols" in ok && ok.cols.poll_options?.join() === "A,B,C" && ok.cols.poll_closes_at === "2026-12-11T12:00:00.000Z");
  assert.ok("error" in checkPollAndLooking({ poll_options: ["A"] }, "poll"));
  assert.ok("error" in checkPollAndLooking({ poll_options: ["A", "B", "C", "D", "E"] }, "poll"));
  assert.ok("error" in checkPollAndLooking({ poll_options: ["Yes", "yes"] }, "poll"));
  const d = checkPollAndLooking({ poll_options: ["A", "B"], poll_days: 99 }, "poll", now);
  assert.ok("cols" in d && d.cols.poll_closes_at === "2026-12-07T12:00:00.000Z");
});
test("looking for: known roles only", () => {
  const r = checkPollAndLooking({ looking_roles: ["vocalist", "hacker", "vocalist"], looking_budget: "Paid · £200" }, "looking_for");
  assert.ok("cols" in r && r.cols.looking_roles?.join() === "vocalist" && r.cols.cta_kind === "interested");
  assert.ok("error" in checkPollAndLooking({ looking_roles: [] }, "looking_for"));
  assert.deepEqual(serviceCategoriesFor(["vocalist", "musician", "dj", "venue"]), ["musician", "dj"]);
});
test("poll percentages add up to 100", () => {
  const r = pollResults(["a", "b", "c"], [0, 1, 2]);
  assert.deepEqual(r.counts, [1, 1, 1]);
  assert.equal(r.pct.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(pollResults(["a", "b"], []).pct, [0, 0]);
});

import { checkAudienceSchedule, isPublicNow, visibleTo } from "../../lib/posts/kinds";
test("audience and schedule", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  const r = checkAudienceSchedule({ audience: "followers", publish_at: "2026-12-12T00:00:00Z" }, now);
  assert.ok("cols" in r && r.cols.audience === "followers" && r.cols.publish_at === "2026-12-12T00:00:00.000Z");
  assert.ok("cols" in checkAudienceSchedule({ audience: "secret" }, now) && (checkAudienceSchedule({ audience: "secret" }, now) as { cols: { audience: string } }).cols.audience === "everyone");
  assert.ok("error" in checkAudienceSchedule({ publish_at: "2026-12-04T12:01:00Z" }, now));
  assert.ok("error" in checkAudienceSchedule({ publish_at: "2027-06-01T00:00:00Z" }, now));
  assert.ok("error" in checkAudienceSchedule({ publish_at: "nonsense" }, now));
});
test("who can see a post (same as the database rule)", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  const A = "a", F = new Set(["a"]), none = new Set<string>();
  assert.equal(visibleTo({ author_id: A }, null, none, none, now), true);
  assert.equal(visibleTo({ author_id: A, audience: "followers" }, "x", none, none, now), false);
  assert.equal(visibleTo({ author_id: A, audience: "followers" }, "f", F, none, now), true);
  assert.equal(visibleTo({ author_id: A, audience: "backstage" }, "f", F, none, now), false);
  assert.equal(visibleTo({ author_id: A, audience: "backstage" }, "m", none, F, now), true);
  assert.equal(visibleTo({ author_id: A, publish_at: "2026-12-05T00:00:00Z" }, "f", F, F, now), false);
  assert.equal(visibleTo({ author_id: A, publish_at: "2026-12-05T00:00:00Z" }, A, none, none, now), true);
  assert.equal(isPublicNow({ audience: "everyone", publish_at: "2026-12-05T00:00:00Z" }, now), false);
});

import { checkWanted, wantedLabel } from "../../lib/posts/kinds";
test("wanted: what, budget, date", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  const r = checkWanted({ wanted_kind: "licence", wanted_licence: "commercial", wanted_budget: "£300", wanted_by: "2026-12-20" }, now);
  assert.ok("cols" in r && r.cols.wanted_budget_pence === 30000 && r.cols.wanted_licence === "commercial" && r.cols.wanted_by === "2026-12-20");
  assert.ok("cols" in checkWanted({ wanted_kind: "beat", wanted_licence: "sync" }, now) && (checkWanted({ wanted_kind: "beat", wanted_licence: "sync" }, now) as { cols: { wanted_licence: unknown } }).cols.wanted_licence === null);
  assert.ok("error" in checkWanted({}, now));
  assert.ok("error" in checkWanted({ wanted_kind: "beat", wanted_budget: "lots" }, now));
  assert.ok("error" in checkWanted({ wanted_kind: "beat", wanted_budget: "0.5" }, now));
  assert.ok("error" in checkWanted({ wanted_kind: "beat", wanted_by: "2026-12-01" }, now));
  assert.equal(wantedLabel("licence", "sync"), "Licence · Sync");
  assert.equal(wantedLabel("gear"), "Gear");
});
