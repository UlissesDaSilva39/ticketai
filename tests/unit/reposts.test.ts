import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanRepostComment, mergeReposts, repostLine, rotatePromoted, timeLeft } from "../../lib/posts/reposts";

test("repost comments are optional, trimmed and limited to 500 characters", () => {
  assert.deepEqual(cleanRepostComment(undefined), { comment: null });
  assert.deepEqual(cleanRepostComment("   "), { comment: null });
  assert.deepEqual(cleanRepostComment("  Going to this one \r\n\n\n\nwho's in? "), { comment: "Going to this one \n\nwho's in?" });
  assert.ok("error" in cleanRepostComment(42));
  assert.ok("error" in cleanRepostComment("x".repeat(501)));
  assert.deepEqual(cleanRepostComment("x".repeat(500)), { comment: "x".repeat(500) });
});

test("reposts sit in time order below promoted posts and are never repeated", () => {
  const by = (id: string, at: string, comment: string | null = null) => ({ id, name: id.toUpperCase(), username: id, comment, at });
  const list = [
    { id: "boosted", created_at: "2026-12-01T00:00:00Z", boosted: true },
    { id: "a", created_at: "2026-12-10T12:00:00Z" },
    { id: "b", created_at: "2026-12-09T12:00:00Z" },
  ];
  const out = mergeReposts(list, [
    { post: { id: "old", created_at: "2026-11-01T00:00:00Z" }, by: by("kofi", "2026-12-10T00:00:00Z", "Going!") },
    { post: { id: "b", created_at: "2026-12-09T12:00:00Z" }, by: by("maya", "2026-12-10T18:00:00Z") },
    { post: { id: "boosted", created_at: "2026-12-01T00:00:00Z", boosted: true }, by: by("amara", "2026-12-11T00:00:00Z") },
  ]);
  assert.deepEqual(out.map((p) => p.id), ["boosted", "b", "a", "old"]);
  assert.equal(out[3].reposted_by?.comment, "Going!");
  assert.equal(out[1].reposted_by?.id, "maya", "a post already on the page moves up and shows who reposted it");
  assert.equal(out[0].reposted_by, undefined, "promoted posts keep their Promoted label only");
  assert.equal(new Set(out.map((p) => p.id)).size, out.length);
  // A repost newer than everything goes straight under the promoted posts.
  const top = mergeReposts(list, [{ post: { id: "new", created_at: "2026-10-01T00:00:00Z" }, by: by("z", "2026-12-11T09:00:00Z") }]);
  assert.deepEqual(top.map((p) => p.id), ["boosted", "new", "a", "b"]);
  // At most 5 reposts are added.
  const many = mergeReposts([], Array.from({ length: 9 }, (_, i) => ({ post: { id: `p${i}`, created_at: "2026-01-01T00:00:00Z" }, by: by(`u${i}`, `2026-12-0${i + 1}T00:00:00Z`) })));
  assert.equal(many.length, 5);
});

test("promoted posts rotate fairly: 3 slots, stable per viewer per hour, everyone gets a turn", () => {
  assert.deepEqual(rotatePromoted(["a", "b", "a"], "x"), ["a", "b"]);
  const ids = ["p1", "p2", "p3", "p4", "p5", "p6"];
  assert.deepEqual(rotatePromoted(ids, "viewer|2026-12-11T10"), rotatePromoted(ids, "viewer|2026-12-11T10"));
  assert.equal(rotatePromoted(ids, "v").length, 3);
  const shown = new Map(ids.map((id) => [id, 0]));
  for (let v = 0; v < 600; v++) for (const id of rotatePromoted(ids, `viewer${v}|h`)) shown.set(id, shown.get(id)! + 1);
  for (const [, n] of shown) assert.ok(n > 200 && n < 400, `each boost is shown about half the time (got ${n})`);
});

test("time left and the reposted line read naturally", () => {
  const now = Date.parse("2026-12-11T10:00:00Z");
  assert.equal(timeLeft("2026-12-12T04:30:00Z", now), "18 hours left");
  assert.equal(timeLeft("2026-12-11T10:40:00Z", now), "40 minutes left");
  assert.equal(timeLeft("2026-12-11T11:00:30Z", now), "1 hour left");
  assert.equal(timeLeft("2026-12-14T10:00:00Z", now), "3 days left");
  assert.equal(timeLeft("2026-12-11T09:00:00Z", now), "Ending now");
  assert.equal(repostLine({ id: "u", name: "Kofi" }, "u"), "You reposted");
  assert.equal(repostLine({ id: "k", name: "Kofi" }, "u"), "Kofi reposted");
});
