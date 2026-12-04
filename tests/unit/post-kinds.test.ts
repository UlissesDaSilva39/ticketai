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
