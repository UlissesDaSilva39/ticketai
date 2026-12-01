// GRID Surveys rules. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanAnswers, surveyAllowedOn, validateAnswers, type Question } from "../../lib/surveys/catalog";

test("shows on the pages from the brief", () => {
  for (const p of ["/home", "/discover", "/discover/artists", "/u/mayao", "/network", "/marketplace", "/live", "/events", "/djs", "/business"]) assert.ok(surveyAllowedOn(p), p);
});

test("never shows on sign-in, money, legal or admin pages", () => {
  for (const p of ["/login", "/signup", "/checkout", "/wallet", "/payments", "/terms", "/privacy", "/admin", "/admin/surveys", "/reset-password", "/live/new", "/messages"]) assert.ok(!surveyAllowedOn(p), p);
});

const Q: Question[] = [
  { id: "use", type: "single", label: "Use", options: ["A", "B"], required: true },
  { id: "nps", type: "scale", label: "NPS", min: 0, max: 10, required: true },
  { id: "next", type: "multi", label: "Next", options: ["X", "Y", "Z"], max: 2 },
  { id: "better", type: "text", label: "Better", maxLength: 10 },
];

test("accepts a valid set of answers", () => {
  assert.equal(validateAnswers(Q, { use: "A", nps: 9, next: ["X"], better: "ok" }), null);
  assert.equal(validateAnswers(Q, { use: "B", nps: 0 }), null);
});

test("rejects missing, made-up or out-of-range answers", () => {
  assert.match(String(validateAnswers(Q, { nps: 5 })), /Use/);
  assert.match(String(validateAnswers(Q, { use: "C", nps: 5 })), /Use/);
  assert.match(String(validateAnswers(Q, { use: "A", nps: 11 })), /NPS/);
  assert.match(String(validateAnswers(Q, { use: "A", nps: 5.5 })), /NPS/);
  assert.match(String(validateAnswers(Q, { use: "A", nps: 5, next: ["X", "Y", "Z"] })), /Next/);
  assert.match(String(validateAnswers(Q, { use: "A", nps: 5, better: "x".repeat(11) })), /Better/);
});

test("drops answers to questions that aren't in the survey", () => {
  assert.deepEqual(Object.keys(cleanAnswers(Q, { use: "A", nps: 3, hacker: "x" })).sort(), ["nps", "use"]);
});
