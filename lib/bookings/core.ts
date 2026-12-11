// GRID Business bookings: offer rules, prices, the tracker and talent matching.
// Pure and unit-tested; the API routes use these before acting.
import { BALANCE_DUE_DAYS, BUYER_FEE_RATE, DEPOSIT_RATE, MAX_PRICE_PENCE, MIN_PRICE_PENCE } from "@/lib/services/catalog";

export const OFFER_DAYS = 5;
export const PAY_WINDOW_HOURS = 24; // unpaid accepted bookings are cancelled after a day (lib/services/orders runServiceJobs)
const DAY = 86_400_000;

export type OfferStatus = "awaiting_approval" | "sent" | "countered" | "accepted" | "declined" | "withdrawn" | "expired" | "not_approved";
export type Offer = {
  id: string; sender_id: string; artist_id: string; org_id: string | null; event_date: string; set_start: string | null; set_end: string | null;
  venue: string; capacity: number | null; fee_pence: number; message: string | null; status: OfferStatus; agreed: boolean;
  counter_fee_pence: number | null; counter_note: string | null; decline_note: string | null; spend_request_id: string | null;
  order_id: string | null; conversation_id: string | null; expires_at: string | null; responded_at: string | null; created_at: string;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** "Sat 14 Mar 2027" style dates; today's date in UTC as YYYY-MM-DD. */
export const today = (now = new Date()) => now.toISOString().slice(0, 10);
export const niceDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(",", "");
/** A real calendar date in YYYY-MM-DD (30 February is not). */
export const realDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
export const daysUntil = (d: string, now = new Date()) => Math.floor((Date.parse(`${d}T12:00:00Z`) - now.getTime()) / DAY);

export type OfferInput = { event_date: string; set_start: string | null; set_end: string | null; venue: string; capacity: number | null; fee_pence: number; message: string | null };

/** Checks what a business typed. Fees are in pounds from the form. */
export function validateOffer(b: Record<string, unknown>, now = new Date()): { ok: true; value: OfferInput } | { ok: false; error: string } {
  const date = typeof b.event_date === "string" && realDate(b.event_date) ? b.event_date : null;
  if (!date) return { ok: false, error: "Pick the date of the gig." };
  if (date <= today(now)) return { ok: false, error: "Pick a date from tomorrow onwards." };
  if (daysUntil(date, now) > 730) return { ok: false, error: "Pick a date within the next two years." };
  const start = typeof b.set_start === "string" && b.set_start ? b.set_start : null;
  const end = typeof b.set_end === "string" && b.set_end ? b.set_end : null;
  if ((start && !TIME.test(start)) || (end && !TIME.test(end))) return { ok: false, error: "Set times look like 23:00." };
  const venue = clean(b.venue, 140);
  if (venue.length < 2) return { ok: false, error: "Add the venue." };
  const cap = b.capacity === null || b.capacity === undefined || b.capacity === "" ? null : Math.round(Number(b.capacity));
  if (cap !== null && !(cap >= 1 && cap <= 100000)) return { ok: false, error: "Capacity should be a number of people." };
  const fee = Math.round(Number(String(b.fee ?? "").replace(/[£,\s]/g, "")) * 100);
  if (!(fee >= MIN_PRICE_PENCE && fee <= MAX_PRICE_PENCE)) return { ok: false, error: `The fee must be between £${MIN_PRICE_PENCE / 100} and £${(MAX_PRICE_PENCE / 100).toLocaleString("en-GB")}.` };
  const message = clean(b.message, 1500) || null;
  return { ok: true, value: { event_date: date, set_start: start, set_end: end, venue, capacity: cap, fee_pence: fee, message } };
}

/** Minutes between set times (handles sets that go past midnight); hours rounded up, 1–24. */
export function setHours(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  let mins = m(end) - m(start);
  if (mins <= 0) mins += 24 * 60;
  return Math.min(24, Math.max(1, Math.ceil(mins / 60)));
}

/** The money, the same way GRID Services prices an on-site booking. */
export function quote(feePence: number, sellerRate: number, eventDate: string, now = new Date()) {
  const buyerFee = Math.round(feePence * BUYER_FEE_RATE);
  const total = feePence + buyerFee;
  const sellerFee = Math.round(feePence * sellerRate);
  const deposit = daysUntil(eventDate, now) > BALANCE_DUE_DAYS ? Math.round(total * DEPOSIT_RATE) : total;
  return { fee: feePence, buyerFee, total, deposit, balance: total - deposit, sellerFee, artistGets: feePence - sellerFee };
}

/** Offers that have run out of time read as expired, even before anything updates the row. */
export function effectiveStatus(o: Pick<Offer, "status" | "expires_at" | "event_date">, now = new Date()): OfferStatus {
  if ((o.status === "sent" || o.status === "countered" || o.status === "awaiting_approval") && (o.event_date <= today(now) || (o.status !== "awaiting_approval" && o.expires_at && Date.parse(o.expires_at) < now.getTime()))) return "expired";
  return o.status;
}

export type OfferAction = "accept" | "decline" | "counter" | "withdraw" | "accept_counter" | "decline_counter" | "pay";
/** Who may do what, given the offer's current state. */
export function allowed(o: Pick<Offer, "status" | "expires_at" | "event_date" | "sender_id" | "artist_id" | "order_id">, me: string, action: OfferAction, now = new Date()): boolean {
  const st = effectiveStatus(o, now);
  const artist = me === o.artist_id, sender = me === o.sender_id;
  switch (action) {
    case "accept": case "decline": case "counter": return artist && st === "sent";
    case "withdraw": return sender && (st === "awaiting_approval" || st === "sent" || st === "countered");
    case "accept_counter": case "decline_counter": return sender && st === "countered";
    case "pay": return sender && st === "accepted" && !!o.order_id;
  }
}

export const OFFER_LABEL: Record<OfferStatus, string> = {
  awaiting_approval: "Waiting for your team's OK", sent: "Waiting for the artist", countered: "Artist suggested another fee", accepted: "Accepted",
  declined: "Declined", withdrawn: "Withdrawn", expired: "Expired", not_approved: "Not approved by your team",
};

/** The business's tracker: offer → (team OK) → accepted → deposit → gig → artist paid. */
export function trackerSteps(o: Pick<Offer, "status" | "spend_request_id" | "expires_at" | "event_date" | "agreed">, orderStatus: string | null, artistFirst: string, now = new Date()) {
  const st = effectiveStatus(o, now);
  const paidStates = ["booked", "awaiting_balance", "performed", "completed", "disputed"];
  const steps: { label: string; done: boolean }[] = [{ label: "Offer made", done: true }];
  if (o.spend_request_id) steps.push({ label: "Team approved", done: !["awaiting_approval", "not_approved"].includes(st) });
  steps.push(
    { label: `${artistFirst} accepted`, done: st === "accepted" },
    { label: "Deposit paid", done: !!orderStatus && paidStates.includes(orderStatus) },
    { label: "Gig night", done: !!orderStatus && ["performed", "completed"].includes(orderStatus) },
    { label: `${artistFirst} paid`, done: orderStatus === "completed" },
  );
  return steps;
}

// ---------------- Talent matching ----------------

export const TALENT_GENRES = ["Afro house", "Afrobeats", "Amapiano", "House", "Deep house", "Tech house", "Techno", "Garage", "UK garage", "Drum & bass", "Jungle", "Dubstep", "Grime", "Hip hop", "R&B", "Soul", "Funk", "Disco", "Pop", "Indie", "Rock", "Punk", "Metal", "Jazz", "Reggae", "Dancehall", "Latin", "Reggaeton", "Trance", "Electronic", "Folk", "Classical", "Gospel"];
export const TALENT_CITIES = ["London", "Manchester", "Birmingham", "Bristol", "Leeds", "Liverpool", "Glasgow", "Edinburgh", "Brighton", "Sheffield", "Newcastle", "Nottingham", "Cardiff", "Belfast", "Dublin", "Berlin", "Amsterdam", "Paris", "Barcelona", "Ibiza", "Lagos", "New York", "Los Angeles", "Toronto"];
export const TALENT_ROLES = ["dj", "band", "vocalist", "musician", "artist"] as const;
export type TalentRole = (typeof TALENT_ROLES)[number];
export type Brief = { roles: TalentRole[]; genres: string[]; city: string | null; date: string | null; budget_pence: number | null; capacity: number | null };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** A plain-words brief without AI: good enough for "techno DJ, Sat 14 March, Manchester, up to £450, 300 cap". */
export function parseBriefSimple(q: string, now = new Date()): Brief {
  const t = q.toLowerCase();
  const has = (w: string) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\&]/g, "\\$&")}([^a-z]|$)`).test(t);
  const genres = TALENT_GENRES.filter((g) => has(g.toLowerCase()) || (g === "Drum & bass" && /\b(dnb|d&b|drum and bass)\b/.test(t)) || (g === "Hip hop" && /\bhip-?hop\b/.test(t)));
  const longest = genres.filter((g) => !genres.some((o) => o !== g && o.toLowerCase().includes(g.toLowerCase()) && o.length > g.length && !/^(house|garage)$/i.test(o)));
  const roles = new Set<TalentRole>();
  if (/\bdjs?\b/.test(t)) roles.add("dj");
  if (/\b(band|group|trio|quartet)\b/.test(t)) roles.add("band");
  if (/\b(singer|vocalist|vocals)\b/.test(t)) roles.add("vocalist");
  if (/\b(musician|player|guitarist|drummer|pianist|saxophonist|bassist)\b/.test(t)) roles.add("musician");
  const city = TALENT_CITIES.find((c) => has(c.toLowerCase())) ?? null;
  const money = t.match(/(?:£|gbp\s?)(\d[\d,]*)(?:\.\d+)?/) ?? t.match(/(?:up to|under|max(?:imum)?|budget(?: of)?)\s*£?(\d[\d,]*)/);
  const budget = money ? Number(money[1].replace(/,/g, "")) * 100 : null;
  const cap = t.match(/(\d[\d,]*)\s*(?:cap\b|capacity|people|person|guests)/) ?? t.match(/capacity\s*(?:of\s*)?(\d[\d,]*)/);
  let date: string | null = null;
  const dm = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b(?:\s+(\d{4}))?/) ?? null;
  const md = !dm ? t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?/) : null;
  const num = !dm && !md ? t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/) : null;
  let d: number | null = null, mo: number | null = null, y: number | null = null;
  if (dm) { d = +dm[1]; mo = MONTHS.indexOf(dm[2]); y = dm[3] ? +dm[3] : null; }
  else if (md) { d = +md[2]; mo = MONTHS.indexOf(md[1]); y = md[3] ? +md[3] : null; }
  else if (num) { d = +num[1]; mo = +num[2] - 1; y = num[3] ? (+num[3] < 100 ? 2000 + +num[3] : +num[3]) : null; }
  if (d !== null && mo !== null && mo >= 0 && mo < 12 && d >= 1 && d <= 31) {
    let year = y ?? now.getUTCFullYear();
    let iso = `${year}-${String(mo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (!y && iso <= today(now)) { year += 1; iso = `${year}-${String(mo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }
    if (!Number.isNaN(Date.parse(`${iso}T12:00:00Z`)) && new Date(`${iso}T12:00:00Z`).getUTCDate() === d) date = iso;
  }
  return { roles: [...roles], genres: longest, city, date, budget_pence: budget && budget > 0 ? budget : null, capacity: cap ? Number(cap[1].replace(/,/g, "")) : null };
}

/** Keeps an AI-read brief inside the lists GRID knows about (never trusts free text). */
export function cleanBrief(b: Partial<Brief>, now = new Date()): Brief {
  const genres = (b.genres ?? []).map((g) => TALENT_GENRES.find((x) => x.toLowerCase() === String(g).toLowerCase())).filter((g): g is string => !!g);
  const roles = (b.roles ?? []).filter((r): r is TalentRole => (TALENT_ROLES as readonly string[]).includes(r));
  const city = typeof b.city === "string" && b.city.trim() ? b.city.trim().replace(/[^\p{L} '-]/gu, "").slice(0, 60) || null : null;
  const date = typeof b.date === "string" && realDate(b.date) && b.date > today(now) ? b.date : null;
  const budget = typeof b.budget_pence === "number" && b.budget_pence > 0 && b.budget_pence <= MAX_PRICE_PENCE * 10 ? Math.round(b.budget_pence) : null;
  const capacity = typeof b.capacity === "number" && b.capacity > 0 && b.capacity <= 100000 ? Math.round(b.capacity) : null;
  return { roles: [...new Set(roles)], genres: [...new Set(genres)], city, date, budget_pence: budget, capacity };
}

export type Candidate = {
  id: string; username: string; name: string; avatar: string | null; roles: string[]; genres: string[]; city: string | null;
  fromPence: number | null; rating: number | null; reviews: number; bookings: number; busy: boolean; newFollowers: number;
};
export type Match = Candidate & { score: number; reasons: string[] };

const gbp = (p: number) => `£${Math.round(p / 100).toLocaleString("en-GB")}`;
const same = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase());

/** Ranks real artists against a brief. Every reason is a fact from GRID data. */
export function rankTalent(list: Candidate[], b: Brief, limit = 8): Match[] {
  const out: Match[] = [];
  for (const c of list) {
    if (b.date && c.busy) continue;
    const reasons: string[] = [];
    let score = 0;
    const roleHit = !b.roles.length || b.roles.some((r) => c.roles.includes(r) || (r === "artist" && c.roles.length > 0));
    if (b.roles.length && !roleHit) continue;
    const genreHit = b.genres.map((g) => c.genres.find((x) => same(x, g))).find(Boolean);
    if (b.genres.length && !genreHit) continue;
    if (genreHit) { score += 40; reasons.push(`Plays ${genreHit.toLowerCase()}`); }
    if (b.city) {
      if (c.city && same(c.city, b.city)) { score += 30; reasons.push(`Based in ${c.city}`); } else score -= 10;
    }
    if (b.date) { score += 15; reasons.push(`Not booked on GRID on ${niceDate(b.date).replace(/ \d{4}$/, "")}`); }
    if (c.fromPence !== null) {
      if (b.budget_pence !== null) {
        if (c.fromPence <= b.budget_pence) { score += 20; reasons.push(`Services from ${gbp(c.fromPence)}, inside your ${gbp(b.budget_pence)}`); }
        else { score -= 25; reasons.push(`Services from ${gbp(c.fromPence)}`); }
      } else reasons.push(`Services from ${gbp(c.fromPence)}`);
    } else if (b.budget_pence !== null) reasons.push("No price listed: send an offer");
    if (c.rating !== null && c.reviews > 0) { score += Math.round(c.rating * 3); reasons.push(`${c.rating.toFixed(1)}★ from ${c.reviews} review${c.reviews === 1 ? "" : "s"}`); }
    if (c.bookings > 0) { score += Math.min(10, c.bookings); reasons.push(`${c.bookings} GRID booking${c.bookings === 1 ? "" : "s"}`); }
    if (c.newFollowers > 0) { score += Math.min(10, Math.round(c.newFollowers / 5)); if (c.newFollowers >= 5) reasons.push(`${c.newFollowers} new followers this month`); }
    if (c.avatar) score += 2;
    out.push({ ...c, score, reasons: reasons.slice(0, 5) });
  }
  return out.sort((a, b2) => b2.score - a.score || a.name.localeCompare(b2.name)).slice(0, limit);
}

/** "+38%" growth, or "New" when there were none before. */
export function growth(now: number, before: number): { pct: number | null; label: string } {
  if (now <= 0) return { pct: 0, label: "0%" };
  if (before <= 0) return { pct: null, label: "New" };
  const pct = Math.round(((now - before) / before) * 100);
  return { pct, label: `${pct >= 0 ? "+" : ""}${pct}%` };
}

/** Chips that show what the search understood. */
export function briefChips(b: Brief): { key: keyof Brief; value: string; label: string }[] {
  const chips: { key: keyof Brief; value: string; label: string }[] = [];
  const R: Record<string, string> = { dj: "DJ", band: "Band", vocalist: "Singer", musician: "Musician", artist: "Artist" };
  for (const r of b.roles) chips.push({ key: "roles", value: r, label: R[r] ?? r });
  if (b.genres.length) for (const g of b.genres) chips.push({ key: "genres", value: g, label: g });
  if (b.city) chips.push({ key: "city", value: b.city, label: b.city });
  if (b.date) chips.push({ key: "date", value: b.date, label: niceDate(b.date) });
  if (b.budget_pence) chips.push({ key: "budget_pence", value: String(b.budget_pence), label: `Up to ${gbp(b.budget_pence)}` });
  if (b.capacity) chips.push({ key: "capacity", value: String(b.capacity), label: `${b.capacity} cap` });
  return chips;
}
