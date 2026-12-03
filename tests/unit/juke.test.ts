import { test } from "node:test";
import assert from "node:assert/strict";
import { genresIn, moodGenres, rank, scoreItem, type Candidate, type Taste } from "../../lib/juke/core";

const now = Date.parse("2026-12-03T12:00:00Z");
const taste = (o: Partial<Taste> = {}): Taste => ({ genres: ["techno"], city: "London", following: new Set(["org1"]), dislikedGenres: new Map(), dislikedSources: new Set(), likedSources: new Set(), ...o });
const ev = (o: Partial<Candidate>): Candidate => ({ type: "event", id: "e", genres: [], city: null, sourceId: null, friendsInvolved: 0, popularity: 0, createdAt: null, startsAt: null, ...o });

test("genres are spotted in text, whole words only", () => {
  assert.deepEqual(genresIn("Drum & Bass all-nighter"), ["dnb"]);
  assert.deepEqual(genresIn("Houseparty quiz"), []);
  assert.ok(moodGenres(["late_night"]).includes("techno"));
});

test("every point of score comes with a reason", () => {
  const s = scoreItem(ev({ genres: ["techno"], city: "London, UK", sourceId: "org1", friendsInvolved: 2, startsAt: "2026-12-05T21:00:00Z" }), taste(), now);
  assert.ok(s.score > 90);
  for (const r of ["You like Techno", "In London", "From an organiser you follow", "2 people you follow are going", "This week"]) assert.ok(s.reasons.includes(r), r);
  assert.deepEqual(scoreItem(ev({}), taste(), now).reasons, ["Something new to try"]);
});

test("'not for me' pushes similar items down", () => {
  const a = ev({ id: "a", genres: ["techno"] }), b = ev({ id: "b", genres: ["house"] });
  const t = taste({ genres: ["techno", "house"], dislikedGenres: new Map([["techno", 2]]) });
  assert.equal(rank([a, b], t, {}, now)[0].item.id, "b");
});

test("mood and genre filters, and no more than 3 of a kind in a row", () => {
  const items: Candidate[] = [1, 2, 3, 4].map((i) => ev({ id: `e${i}`, genres: ["techno"], popularity: 100 - i })).concat([{ ...ev({ id: "p1", genres: ["techno"] }), type: "person" }]);
  const r = rank(items, taste(), {}, now);
  assert.equal(r[3].item.type, "person");
  assert.equal(rank(items, taste(), { genre: "jazz" }, now).length, 0);
  assert.equal(rank(items, taste(), { mood: ["late_night"] }, now).length, 5);
});
