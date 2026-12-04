import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_FORMATS, TIPS, cleanQuestion, defaultSessionPost, isSessionFormat, rankQuestions, sessionFormatLabel, sessionWhen } from "../../lib/live/sessions";
import { GIFTS, isLiveCategory } from "../../lib/live/catalog";

test("formats map to real live categories", () => {
  for (const f of SESSION_FORMATS) assert.ok(isLiveCategory(f.category), f.id);
  assert.equal(isSessionFormat("masterclass"), true);
  assert.equal(isSessionFormat("dj-set"), false);
  assert.equal(sessionFormatLabel("anr"), "A&R listening");
  assert.equal(sessionFormatLabel(null), null);
});

test("every tip is an existing gift at 1 coin = 1p", () => {
  for (const t of TIPS) {
    const g = GIFTS.find((x) => x.id === t.giftId);
    assert.ok(g, t.giftId);
    assert.equal(g!.coins, t.coins);
    assert.equal(t.coins, t.pounds * 100);
  }
});

test("questions are tidied and length-checked", () => {
  assert.equal(cleanQuestion("  How   loud\nshould it be? "), "How loud should it be?");
  assert.equal(cleanQuestion("hi"), null);
  assert.equal(cleanQuestion(undefined), null);
  assert.equal(cleanQuestion("x".repeat(400))!.length, 280);
});

test("open questions first, most votes first, then oldest", () => {
  const r = rankQuestions([
    { id: "a", votes: 3, answered: true, at: "2026-01-01T10:00:00Z" },
    { id: "b", votes: 1, answered: false, at: "2026-01-01T10:00:00Z" },
    { id: "c", votes: 5, answered: false, at: "2026-01-01T10:05:00Z" },
    { id: "d", votes: 1, answered: false, at: "2026-01-01T09:00:00Z" },
  ]);
  assert.deepEqual(r.map((q) => q.id), ["c", "d", "b", "a"]);
});

test("when: today / tomorrow / weekday in UK time", () => {
  const now = Date.parse("2026-12-04T09:00:00Z");
  assert.equal(sessionWhen("2026-12-04T18:00:00Z", now), "Today 18:00");
  assert.equal(sessionWhen("2026-12-05T18:00:00Z", now), "Tomorrow 18:00");
  assert.match(sessionWhen("2026-12-08T18:00:00Z", now)!, /^Tue 8 Dec 18:00$/);
  assert.equal(sessionWhen(null), null);
  assert.equal(sessionWhen("nope"), null);
});

test("default feed post", () => {
  assert.match(defaultSessionPost("masterclass", "Vocal mixing", "Tomorrow 18:00"), /^New masterclass tomorrow 18:00: Vocal mixing\./);
  assert.match(defaultSessionPost("qa", "Ask me anything", "Tue 8 Dec 18:00"), /on Tue 8 Dec 18:00/);
  assert.match(defaultSessionPost("anr", "Demo day", "Today 14:00"), /^New A&R listening session today 14:00: Demo day/);
  assert.equal(defaultSessionPost("anr", "Demo day", null), "I'm live now: Demo day. Come and ask your questions.");
});

test("guests can browse the Sessions hub but not host", async () => {
  const { isPublicPath } = await import("../../lib/access");
  assert.ok(isPublicPath("/sessions"));
  assert.ok(!isPublicPath("/sessions/new"));
});

// ---------- Part 2: paid extras ----------
import { HOST_SHARES, checkPaidExtras, earningsSummary, hostEarn, poundsToPence, replayOpen, settleAction, ticketOnSale } from "../../lib/live/session-money";
import { snapshotUrl } from "../../lib/live/catalog";

test("fees: host keeps 90% tickets, 70% priority, 85% slots (rounded down)", () => {
  assert.deepEqual(HOST_SHARES, { ticket: 0.9, priority: 0.7, slot: 0.85 });
  assert.equal(hostEarn("ticket", 1200), 1080);
  assert.equal(hostEarn("priority", 300), 210);
  assert.equal(hostEarn("slot", 800), 680);
  assert.equal(hostEarn("slot", 999), 849);
});

test("prices in pounds", () => {
  assert.equal(poundsToPence("12"), 1200);
  assert.equal(poundsToPence("£8.50"), 850);
  assert.equal(poundsToPence(""), null);
  assert.ok(Number.isNaN(poundsToPence("abc")!));
  assert.ok(Number.isNaN(poundsToPence("1.234")!));
});

test("host form: extras are off by default and checked", () => {
  const none = checkPaidExtras({});
  assert.ok("cols" in none && none.cols.ticket_pence === null && none.cols.slot_count === null && none.cols.backstage_free === false);
  const all = checkPaidExtras({ ticketPounds: "12", backstageFree: true, replayDays: 30, priorityPounds: "3", slotPounds: "8", slotCount: "10" });
  assert.ok("cols" in all);
  if ("cols" in all) assert.deepEqual(all.cols, { ticket_pence: 1200, backstage_free: true, priority_pence: 300, slot_pence: 800, slot_count: 10, replay_days: 30 });
  assert.ok("error" in checkPaidExtras({ ticketPounds: "0.50" }));
  assert.ok("error" in checkPaidExtras({ ticketPounds: "900" }));
  assert.ok("error" in checkPaidExtras({ priorityPounds: "60" }));
  assert.ok("error" in checkPaidExtras({ slotPounds: "8", slotCount: "0" }));
  assert.ok("error" in checkPaidExtras({ slotPounds: "8", slotCount: "51" }));
  assert.ok("error" in checkPaidExtras({ ticketPounds: "x" }));
  // Backstage-free and replay only make sense with a ticket.
  const t = checkPaidExtras({ backstageFree: true, replayDays: 30, priorityPounds: "2" });
  assert.ok("cols" in t && t.cols.backstage_free === false && t.cols.replay_days === null);
});

const S = (o: Partial<{ status: "scheduled" | "live" | "ended"; startedAt: string | null; endedAt: string | null; replayDays: number | null }> = {}) => ({ status: "live" as const, startedAt: "2026-12-01T18:00:00Z", endedAt: null, replayDays: 30, ...o });
const P = (o: Partial<Parameters<typeof settleAction>[0]>) => ({ id: "p", kind: "ticket" as const, status: "paid", paid_at: "2026-12-01T17:00:00Z", ...o });

test("settlement: who gets paid and who gets refunded", () => {
  const ended = S({ status: "ended", endedAt: "2026-12-01T19:00:00Z" });
  const cancelled = S({ status: "ended", startedAt: null, endedAt: "2026-12-01T19:00:00Z" });
  // tickets
  assert.equal(settleAction(P({}), S()), "keep");
  assert.equal(settleAction(P({}), ended), "earn");
  assert.equal(settleAction(P({}), cancelled), "refund");
  // priority questions
  assert.equal(settleAction(P({ kind: "priority", question_answered: true }), S()), "earn");
  assert.equal(settleAction(P({ kind: "priority", question_hidden: true }), S()), "refund");
  assert.equal(settleAction(P({ kind: "priority" }), S()), "keep");
  assert.equal(settleAction(P({ kind: "priority" }), ended), "refund");
  assert.equal(settleAction(P({ kind: "priority", question_answered: true }), cancelled), "refund");
  // slots
  assert.equal(settleAction(P({ kind: "slot", slot_state: "played" }), S()), "earn");
  assert.equal(settleAction(P({ kind: "slot", slot_state: "skipped" }), S()), "refund");
  assert.equal(settleAction(P({ kind: "slot", slot_state: "queued" }), S()), "keep");
  assert.equal(settleAction(P({ kind: "slot", slot_state: "playing" }), ended), "refund");
  // never touch rows that aren't simply "paid"
  for (const status of ["earned", "refunded", "refunding", "pending_payment"]) assert.equal(settleAction(P({ status }), ended), "keep");
});

test("replay window and when tickets are on sale", () => {
  const end = Date.parse("2026-12-01T19:00:00Z");
  const ended = S({ status: "ended", endedAt: new Date(end).toISOString(), replayDays: 30 });
  assert.equal(replayOpen(ended, end + 29 * 86400000), true);
  assert.equal(replayOpen(ended, end + 31 * 86400000), false);
  assert.equal(replayOpen(S({ status: "ended", startedAt: null }), end), false);
  assert.equal(replayOpen(S({ status: "ended", replayDays: null }), end), false);
  assert.equal(ticketOnSale(S({ status: "scheduled", startedAt: null }), false), true);
  assert.equal(ticketOnSale(S(), false), true);
  assert.equal(ticketOnSale(ended, false, end + 86400000), false);
  assert.equal(ticketOnSale(ended, true, end + 86400000), true);
  assert.equal(ticketOnSale(ended, true, end + 40 * 86400000), false);
});

test("earnings summary adds up (example from the design)", () => {
  const rows = [
    ...Array.from({ length: 142 }, () => ({ kind: "ticket" as const, status: "earned", amount_pence: 1200, host_earn_pence: 1080 })),
    ...Array.from({ length: 9 }, () => ({ kind: "priority" as const, status: "earned", amount_pence: 300, host_earn_pence: 210 })),
    { kind: "priority" as const, status: "refunded", amount_pence: 300, host_earn_pence: 210 },
    ...Array.from({ length: 8 }, () => ({ kind: "slot" as const, status: "earned", amount_pence: 800, host_earn_pence: 680 })),
    ...Array.from({ length: 2 }, () => ({ kind: "slot" as const, status: "refunded", amount_pence: 800, host_earn_pence: 680 })),
  ];
  const e = earningsSummary(rows, 2170);
  assert.equal(e.tickets.pence, 153360);
  assert.equal(e.priority.pence, 1890);
  assert.equal(e.slots.pence, 5440);
  assert.equal(e.totalPence, 162860);
  assert.deepEqual(e.refunded, { tickets: 0, priority: 1, slots: 2 });
});

test("paid sessions never show a public stream snapshot", () => {
  assert.equal(snapshotUrl({ provider: "youtube", ref: "private" }), null);
  assert.ok(snapshotUrl({ provider: "youtube", ref: "abcdefghijk" }));
});

test("paid priority questions go first, in the order they were paid", () => {
  const r = rankQuestions([
    { id: "a", votes: 30, answered: false, at: "2026-01-01T10:00:00Z" },
    { id: "p2", votes: 0, answered: false, at: "2026-01-01T10:09:00Z", priority: true },
    { id: "p1", votes: 0, answered: false, at: "2026-01-01T10:05:00Z", priority: true },
    { id: "done", votes: 50, answered: true, at: "2026-01-01T09:00:00Z", priority: true },
  ]);
  assert.deepEqual(r.map((q) => q.id), ["p1", "p2", "a", "done"]);
});
