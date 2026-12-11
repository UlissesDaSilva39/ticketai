import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPartDetails, detailsTag, mismatchText, mismatches } from "../../lib/compose/core";

test("part details: all optional, clear reasons when wrong", () => {
  assert.deepEqual(cleanPartDetails({}), { ok: true, value: { bpm: null, meter: null, key: null, genre: null, role: null } });
  assert.deepEqual(cleanPartDetails({ bpm: "120", meter: 4, key: " A  minor ", genre: "House", role: "producer" }), { ok: true, value: { bpm: 120, meter: 4, key: "A minor", genre: "House", role: "producer" } });
  assert.equal((cleanPartDetails({ bpm: 400 }) as { error: string }).error, "Tempo should be between 30 and 300 BPM.");
  assert.equal((cleanPartDetails({ bpm: "12.5" }) as { ok: boolean }).ok, false);
  assert.equal((cleanPartDetails({ meter: 8 }) as { ok: boolean }).ok, false);
  assert.equal((cleanPartDetails({ role: "<script>" }) as { ok: boolean }).ok, false);
  assert.equal((cleanPartDetails({ key: "x".repeat(30) }) as { value: { key: string } }).value.key.length, 12);
});

test("part details: match check against the track", () => {
  const track = { bpm: 120, meter: 4, key: "A minor" };
  assert.deepEqual(mismatches({ bpm: 120, meter: 4, key: "a min" }, track), [], "A min = A minor");
  assert.equal(mismatchText({ bpm: null, meter: null, key: null }, track), null, "unknown values never warn");
  assert.equal(mismatchText({ bpm: 124, meter: 4, key: "A minor" }, track), "This part is 124 BPM but the track is 120 BPM, so it won't line up when everyone plays together. Export it to match the track, or add it anyway.");
  assert.match(mismatchText({ bpm: 120, meter: 3, key: "C major" }, track)!, /^It's in 3\/4 but the track is 4\/4; it's in C major but the track is in A minor, so/);
  assert.equal(mismatchText({ bpm: 124, meter: 4, key: null }, { bpm: null, meter: 4, key: null }), null, "no track tempo, nothing to compare");
  assert.equal(detailsTag({ bpm: 120, meter: 4, key: "A minor" }), "120 BPM · 4/4 · A minor");
  assert.equal(detailsTag({}), "");
});
