// Booking a call with the GRID team: turns the admin's weekly hours into open
// time slots, and builds the calendar invite (.ics) sent to both sides.
// Pure functions (no database), so they are unit-tested.

export const SUPPORT_TZ = "Europe/London";
export const BOOKING_DAYS_AHEAD = 14;
export const MIN_NOTICE_MS = 12 * 60 * 60 * 1000;

export type Availability = { weekday: number; start_time: string; end_time: string; slot_minutes: number; active: boolean };

/** Minutes that London is ahead of UTC at this instant (0 in winter, 60 in summer). */
function londonOffsetMin(at: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: SUPPORT_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** The UTC instant of a London wall-clock time. */
export function londonToUtc(y: number, m: number, d: number, hh: number, mm: number) {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = guess - londonOffsetMin(new Date(guess)) * 60000;
  return new Date(guess - londonOffsetMin(new Date(first)) * 60000);
}

/** London calendar date (y, m, d, weekday 0=Sunday) for an instant. */
function londonDate(at: Date) {
  const s = new Intl.DateTimeFormat("en-CA", { timeZone: SUPPORT_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d, weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

const hm = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/**
 * Open slots (as ISO strings, UTC) from `now` for the next `days` days, using
 * the weekly hours, leaving out booked start times and anything too soon.
 */
export function openSlots(hours: Availability[], booked: string[], now = new Date(), days = BOOKING_DAYS_AHEAD): string[] {
  const taken = new Set(booked.map((b) => new Date(b).toISOString()));
  const out: string[] = [];
  for (let i = 0; i <= days; i++) {
    const { y, m, d, weekday } = londonDate(new Date(now.getTime() + i * 86400000));
    for (const h of hours) {
      if (!h.active || h.weekday !== weekday) continue;
      const step = Math.max(10, Math.min(120, h.slot_minutes || 30));
      for (let t = hm(h.start_time); t + step <= hm(h.end_time); t += step) {
        const at = londonToUtc(y, m, d, Math.floor(t / 60), t % 60);
        const iso = at.toISOString();
        if (at.getTime() - now.getTime() < MIN_NOTICE_MS || taken.has(iso)) continue;
        out.push(iso);
      }
    }
  }
  return [...new Set(out)].sort();
}

/** Slot length for a given start, from the matching weekly hours (default 30). */
export function slotMinutesFor(hours: Availability[], iso: string) {
  const at = new Date(iso);
  const { weekday } = londonDate(at);
  return hours.find((h) => h.active && h.weekday === weekday)?.slot_minutes ?? 30;
}

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Lines longer than 75 bytes must be folded (RFC 5545). */
const fold = (line: string) => line.match(/.{1,73}/g)!.join("\r\n ");

/** A calendar invite both sides can add to Google, Outlook or Apple Calendar. */
export function buildIcs(o: { uid: string; start: Date; minutes: number; summary: string; description: string; organizerEmail: string; attendeeEmail: string; attendeeName: string; method?: "REQUEST" | "CANCEL" }) {
  const end = new Date(o.start.getTime() + o.minutes * 60000);
  const method = o.method ?? "REQUEST";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GRID//Support//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${o.uid}`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(o.start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(o.summary)}`,
    `DESCRIPTION:${icsText(o.description)}`,
    `ORGANIZER;CN=GRID Support:mailto:${o.organizerEmail}`,
    `ATTENDEE;CN=${icsText(o.attendeeName)};ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${o.attendeeEmail}`,
    `STATUS:${method === "CANCEL" ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .map(fold)
    .join("\r\n");
}

/** "Tue 9 Dec, 10:30" in London time. */
export const slotLabel = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: SUPPORT_TZ, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
