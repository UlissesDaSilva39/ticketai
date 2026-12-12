import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES, cleanStatus, cleanTop8, cleanWall, themeOf, TOP8, WALL_MAX } from "../../lib/profile/space-core";

const me = "22222222-2222-2222-2222-222222222222";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("space: six themes, unknown falls back to GRID green", () => {
  assert.equal(THEMES.length, 6);
  assert.equal(themeOf("neon").id, "neon");
  assert.equal(themeOf("hacker").id, "grid");
  assert.equal(themeOf(undefined).id, "grid");
  for (const t of THEMES) assert.ok(t.cover.includes("bg-gradient") && t.page.startsWith("bg-"), t.id);
});

test("space: status is short, plain and link-free", () => {
  assert.deepEqual(cleanStatus("  In the   studio 🔥 "), { ok: true, value: "In the studio 🔥" });
  assert.deepEqual(cleanStatus(""), { ok: true, value: null });
  assert.equal(cleanStatus("x".repeat(101)).ok, false);
  assert.equal(cleanStatus("new single at https://x.co").ok, false);
  assert.equal(cleanStatus("buy at mystore.com").ok, false);
});

test("space: Top 8 keeps order, drops repeats, bad ids and yourself, max 8", () => {
  assert.deepEqual(cleanTop8([id(2), id(1), id(2), "nope", me, id(3).toUpperCase()], me), [id(2), id(1), id(3)]);
  assert.equal(cleanTop8(Array.from({ length: 12 }, (_, i) => id(i + 1)), me).length, TOP8);
  assert.deepEqual(cleanTop8("x", me), []);
});

test("space: wall posts are short with no links", () => {
  assert.deepEqual(cleanWall("  That show was crazy!!  🔥 "), { ok: true, value: "That show was crazy!! 🔥" });
  assert.equal(cleanWall("   ").ok, false);
  assert.equal(cleanWall("x".repeat(WALL_MAX + 1)).ok, false);
  const link = cleanWall("free beats www.scam.biz");
  assert.equal(link.ok, false);
  assert.equal(cleanWall("check http://a.b").ok, false);
  assert.equal(cleanWall("line one\n\n\n\nline two").ok && (cleanWall("line one\n\n\n\nline two") as { value: string }).value, "line one\n\nline two");
});
