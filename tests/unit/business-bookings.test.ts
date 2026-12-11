import { test } from "node:test";
import assert from "node:assert/strict";
import { allowed, briefChips, cleanBrief, effectiveStatus, growth, parseBriefSimple, quote, rankTalent, setHours, trackerSteps, validateOffer, type Candidate } from "../../lib/bookings/core";
import { BIZ_EXPLORE, BIZ_MY_APPS, BIZ_SALES, BIZ_TALENT } from "../../lib/nav/business";

const NOW = new Date("2027-01-10T12:00:00Z");
const S = "s0000000-0000-4000-8000-000000000001", A = "a0000000-0000-4000-8000-000000000001", X = "x0000000-0000-4000-8000-000000000001";

test("validateOffer: good offer", () => {
  const v = validateOffer({ event_date: "2027-03-14", set_start: "23:00", set_end: "01:00", venue: "  Peckham   Sound ", capacity: "300", fee: "£400", message: " Afro house night " }, NOW);
  assert.ok(v.ok);
  if (v.ok) assert.deepEqual(v.value, { event_date: "2027-03-14", set_start: "23:00", set_end: "01:00", venue: "Peckham Sound", capacity: 300, fee_pence: 40000, message: "Afro house night" });
});

test("validateOffer: rejects bad input with plain messages", () => {
  const base = { event_date: "2027-03-14", venue: "Peckham Sound", fee: "400" };
  assert.match((validateOffer({ ...base, event_date: "2027-01-10" }, NOW) as { error: string }).error, /tomorrow/);
  assert.match((validateOffer({ ...base, event_date: "2030-01-01" }, NOW) as { error: string }).error, /two years/);
  assert.match((validateOffer({ ...base, fee: "2" }, NOW) as { error: string }).error, /between £5/);
  assert.match((validateOffer({ ...base, venue: "" }, NOW) as { error: string }).error, /venue/);
  assert.match((validateOffer({ ...base, set_start: "25:00" }, NOW) as { error: string }).error, /23:00/);
  assert.match((validateOffer({ ...base, capacity: "-3" }, NOW) as { error: string }).error, /Capacity/);
  assert.match((validateOffer({ ...base, event_date: "2027-02-30" }, NOW) as { error: string }).error, /date/);
});

test("setHours handles sets past midnight", () => {
  assert.equal(setHours("23:00", "01:00"), 2);
  assert.equal(setHours("21:30", "23:00"), 2);
  assert.equal(setHours("22:00", "22:00"), 24);
  assert.equal(setHours(null, "01:00"), null);
});

test("quote: same money as GRID Services on-site bookings", () => {
  const far = quote(40000, 0.1, "2027-03-14", NOW);
  assert.deepEqual(far, { fee: 40000, buyerFee: 2000, total: 42000, deposit: 12600, balance: 29400, sellerFee: 4000, artistGets: 36000 });
  const near = quote(40000, 0.05, "2027-01-15", NOW);
  assert.equal(near.deposit, near.total);
  assert.equal(near.balance, 0);
  assert.equal(near.artistGets, 38000);
});

const offer = (status: string, extra: Record<string, unknown> = {}) => ({ status, expires_at: "2027-01-12T12:00:00Z", event_date: "2027-03-14", sender_id: S, artist_id: A, order_id: null, spend_request_id: null, agreed: false, ...extra }) as never;

test("effectiveStatus: open offers expire after their time or on the gig date", () => {
  assert.equal(effectiveStatus(offer("sent"), NOW), "sent");
  assert.equal(effectiveStatus(offer("sent", { expires_at: "2027-01-09T00:00:00Z" }), NOW), "expired");
  assert.equal(effectiveStatus(offer("countered", { expires_at: "2027-01-09T00:00:00Z" }), NOW), "expired");
  assert.equal(effectiveStatus(offer("awaiting_approval", { expires_at: null, event_date: "2027-01-10" }), NOW), "expired");
  assert.equal(effectiveStatus(offer("accepted", { expires_at: "2027-01-01T00:00:00Z" }), NOW), "accepted");
});

test("allowed: who can do what", () => {
  assert.equal(allowed(offer("sent"), A, "accept", NOW), true);
  assert.equal(allowed(offer("sent"), A, "counter", NOW), true);
  assert.equal(allowed(offer("sent"), S, "accept", NOW), false);
  assert.equal(allowed(offer("sent"), X, "decline", NOW), false);
  assert.equal(allowed(offer("sent"), S, "withdraw", NOW), true);
  assert.equal(allowed(offer("sent"), A, "withdraw", NOW), false);
  assert.equal(allowed(offer("countered"), S, "accept_counter", NOW), true);
  assert.equal(allowed(offer("countered"), A, "accept", NOW), false);
  assert.equal(allowed(offer("accepted"), S, "pay", NOW), false);
  assert.equal(allowed(offer("accepted", { order_id: "o" }), S, "pay", NOW), true);
  assert.equal(allowed(offer("accepted", { order_id: "o" }), A, "pay", NOW), false);
  assert.equal(allowed(offer("sent", { expires_at: "2027-01-09T00:00:00Z" }), A, "accept", NOW), false);
  assert.equal(allowed(offer("declined"), S, "withdraw", NOW), false);
});

test("trackerSteps: team step only when there was a team request", () => {
  const plain = trackerSteps(offer("sent"), null, "Nia", NOW);
  assert.deepEqual(plain.map((s) => s.label), ["Offer made", "Nia accepted", "Deposit paid", "Gig night", "Nia paid"]);
  const team = trackerSteps(offer("accepted", { spend_request_id: "r" }), "booked", "Nia", NOW);
  assert.deepEqual(team.map((s) => [s.label, s.done]), [["Offer made", true], ["Team approved", true], ["Nia accepted", true], ["Deposit paid", true], ["Gig night", false], ["Nia paid", false]]);
  assert.equal(trackerSteps(offer("awaiting_approval", { spend_request_id: "r" }), null, "Nia", NOW)[1].done, false);
  assert.equal(trackerSteps(offer("accepted"), "completed", "Nia", NOW).every((s) => s.done), true);
});

test("parseBriefSimple reads a typical request", () => {
  const b = parseBriefSimple("Afro house or techno DJ, Sat 14 March, 300 cap, Manchester, up to £450", NOW);
  assert.deepEqual(b, { roles: ["dj"], genres: ["Afro house", "Techno"], city: "Manchester", date: "2027-03-14", budget_pence: 45000, capacity: 300 });
});

test("parseBriefSimple: other phrasings", () => {
  const a = parseBriefSimple("jazz trio for a wedding on 5/6, budget 1,200, 120 guests, London", NOW);
  assert.equal(a.date, "2027-06-05");
  assert.equal(a.budget_pence, 120000);
  assert.equal(a.capacity, 120);
  assert.deepEqual(a.roles, ["band"]);
  assert.deepEqual(a.genres, ["Jazz"]);
  const b = parseBriefSimple("dnb dj january 2nd", NOW);
  assert.equal(b.date, "2028-01-02", "a date already passed this year means next year");
  assert.deepEqual(b.genres, ["Drum & bass"]);
  const c = parseBriefSimple("singer for a house party", NOW);
  assert.deepEqual(c.roles, ["vocalist"]);
  assert.deepEqual(c.genres, ["House"]);
  assert.equal(parseBriefSimple("31 feb techno", NOW).date, null);
});

test("cleanBrief keeps only known values", () => {
  const b = cleanBrief({ roles: ["dj", "wizard" as never], genres: ["techno", "space polka"], city: "Manchester<script>", date: "2026-01-01", budget_pence: -5, capacity: 300 }, NOW);
  assert.deepEqual(b, { roles: ["dj"], genres: ["Techno"], city: "Manchesterscript", date: null, budget_pence: null, capacity: 300 });
});

const c = (o: Partial<Candidate>): Candidate => ({ id: o.name ?? "x", username: "u", name: "X", avatar: null, roles: ["dj"], genres: [], city: null, fromPence: null, rating: null, reviews: 0, bookings: 0, busy: false, newFollowers: 0, ...o });

test("rankTalent: filters by role, genre and availability, ranks by fit, reasons are facts", () => {
  const brief = { roles: ["dj" as const], genres: ["Techno"], city: "Manchester", date: "2027-03-14", budget_pence: 45000, capacity: 300 };
  const list = [
    c({ name: "Best", genres: ["Techno"], city: "Manchester", fromPence: 35000, rating: 4.9, reviews: 11, bookings: 3 }),
    c({ name: "Far", genres: ["Techno"], city: "Leeds", fromPence: 25000 }),
    c({ name: "Pricey", genres: ["Techno"], city: "Manchester", fromPence: 90000 }),
    c({ name: "Busy", genres: ["Techno"], city: "Manchester", busy: true }),
    c({ name: "Wrong genre", genres: ["Jazz"], city: "Manchester" }),
    c({ name: "Band", roles: ["band"], genres: ["Techno"], city: "Manchester" }),
  ];
  const r = rankTalent(list, brief);
  assert.deepEqual(r.map((x) => x.name), ["Best", "Far", "Pricey"]);
  assert.deepEqual(r[0].reasons, ["Plays techno", "Based in Manchester", "Not booked on GRID on Sun 14 Mar", "Services from £350, inside your £450", "4.9★ from 11 reviews"]);
  const afro = rankTalent([c({ name: "Nia", genres: ["Afro house"] })], { roles: [], genres: ["House"], city: null, date: null, budget_pence: null, capacity: null });
  assert.equal(afro[0].reasons[0], "Plays afro house", "names the artist's own genre");
  assert.ok(r[2].reasons.includes("Services from £900"));
});

test("rankTalent: no price listed is said plainly", () => {
  const r = rankTalent([c({ name: "N", genres: ["House"] })], { roles: [], genres: [], city: null, date: null, budget_pence: 30000, capacity: null });
  assert.ok(r[0].reasons.includes("No price listed: send an offer"));
});

test("growth and chips", () => {
  assert.deepEqual(growth(138, 100), { pct: 38, label: "+38%" });
  assert.deepEqual(growth(5, 0), { pct: null, label: "New" });
  assert.deepEqual(growth(0, 7), { pct: 0, label: "0%" });
  const chips = briefChips({ roles: ["dj"], genres: ["Techno"], city: "Leeds", date: "2027-03-14", budget_pence: 45000, capacity: 300 });
  assert.deepEqual(chips.map((x) => x.label), ["DJ", "Techno", "Leeds", "Sun 14 Mar 2027", "Up to £450", "300 cap"]);
});

test("menu has the new talent tools and stays internal and unique", () => {
  const all = [...BIZ_MY_APPS, ...BIZ_TALENT, ...BIZ_SALES, ...BIZ_EXPLORE];
  for (const h of ["/business#ai", "/business/insights", "/bookings"]) assert.ok(all.some((l) => l.href === h), h);
  assert.equal(new Set(all.map((l) => l.id)).size, all.length);
});
