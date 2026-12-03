// GRID Business calendar rules (pure, unit-tested). Times are entered and
// shown in UK time (Europe/London) and stored in UTC.
export const BOOKING_KINDS = [
  { id: "gig", label: "Gig / show" }, { id: "hold", label: "Hold" }, { id: "studio", label: "Studio session" }, { id: "rehearsal", label: "Rehearsal" },
  { id: "release", label: "Release" }, { id: "travel", label: "Travel" }, { id: "meeting", label: "Meeting" }, { id: "other", label: "Other" },
] as const;
export const BOOKING_STATUS = [{ id: "pencil", label: "Pencilled" }, { id: "confirmed", label: "Confirmed" }, { id: "cancelled", label: "Cancelled" }] as const;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** London offset (minutes ahead of UTC) at a given instant. */
function londonOffset(at: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at);
  const g = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return (Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - Math.floor(at.getTime() / 60000) * 60000) / 60000;
}
/** "2026-07-12T21:00" (UK time) → UTC Date; null if invalid. */
export function londonToUtc(local: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (isNaN(asUtc)) return null;
  let t = asUtc - londonOffset(new Date(asUtc)) * 60000;
  t = asUtc - londonOffset(new Date(t)) * 60000; // second pass settles the clock-change edge
  return new Date(t);
}
/** UTC ISO → "2026-07-12T21:00" in UK time (for form fields). */
export function utcToLondonInput(iso: string) {
  const d = new Date(iso);
  const s = new Date(d.getTime() + londonOffset(d) * 60000).toISOString();
  return s.slice(0, 16);
}
export const ukDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/London" }); // YYYY-MM-DD
export const ukTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
export function checkBooking(b: Record<string, unknown>) {
  const title = str(b.title, 160);
  if (!title) return { error: "Give it a title." } as const;
  const start = londonToUtc(String(b.starts ?? "")), end = londonToUtc(String(b.ends ?? ""));
  if (!start || !end) return { error: "Pick a start and end time." } as const;
  if (end <= start) return { error: "The end has to be after the start." } as const;
  if (end.getTime() - start.getTime() > 31 * 86400000) return { error: "Bookings can be up to 31 days long." } as const;
  const fee = str(b.fee, 12).replace(/[£,\s]/g, "");
  if (fee && !/^\d+(\.\d{1,2})?$/.test(fee)) return { error: "The fee should be an amount like 300 or 250.50." } as const;
  return { row: {
    title, kind: BOOKING_KINDS.find((k) => k.id === b.kind)?.id ?? "gig", status: BOOKING_STATUS.find((k) => k.id === b.status)?.id ?? "pencil",
    starts_at: start.toISOString(), ends_at: end.toISOString(), resource: str(b.resource, 120) || null, location: str(b.location, 160) || null,
    contact_id: typeof b.contact_id === "string" && UUID.test(b.contact_id) ? b.contact_id : null,
    fee_pence: fee ? Math.round(Number(fee) * 100) : null, notes: typeof b.notes === "string" ? b.notes.trim().slice(0, 4000) || null : null,
  } } as const;
}

export type Slot = { id: string; title: string; starts_at: string; ends_at: string; resource: string | null; status: string };
/** Bookings for the same artist/room/person that overlap in time (cancelled ones never clash). */
export function clashes(candidate: Omit<Slot, "id" | "title"> & { id?: string }, others: Slot[]) {
  if (!candidate.resource || candidate.status === "cancelled") return [];
  const r = candidate.resource.toLowerCase();
  const s = Date.parse(candidate.starts_at), e = Date.parse(candidate.ends_at);
  return others.filter((o) => o.id !== candidate.id && o.status !== "cancelled" && o.resource?.toLowerCase() === r && Date.parse(o.starts_at) < e && Date.parse(o.ends_at) > s);
}

/** Weeks (Mon–Sun) covering a month, as YYYY-MM-DD strings; days outside the month are flagged. */
export function monthGrid(month: string) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(first.getTime() - ((first.getUTCDay() + 6) % 7) * 86400000);
  const weeks: { day: string; inMonth: boolean }[][] = [];
  for (let w = 0; w < 6; w++) {
    const row = Array.from({ length: 7 }, (_, i) => { const d = new Date(start.getTime() + (w * 7 + i) * 86400000); return { day: d.toISOString().slice(0, 10), inMonth: d.getUTCMonth() === m - 1 }; });
    if (w > 3 && !row.some((x) => x.inMonth)) break;
    weeks.push(row);
  }
  return weeks;
}
export const monthOf = (m: string | undefined, now = new Date()) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(m ?? "") ? m! : new Date(now).toLocaleDateString("en-CA", { timeZone: "Europe/London" }).slice(0, 7));
export const shiftMonth = (m: string, by: number) => { const [y, mo] = m.split("-").map(Number); const d = new Date(Date.UTC(y, mo - 1 + by, 1)); return d.toISOString().slice(0, 7); };
