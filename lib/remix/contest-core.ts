// GRID Remix contests: shared (client-safe) rules.
export const PRIZE_MIN = 1000, PRIZE_MAX = 500_000; // £10 to £5,000 (0 = no cash prize)
export const MIN_DAYS = 3, MAX_DAYS = 60;
export const MAX_ENTRIES = 2;
export const NEW_ACCOUNT_HOURS = 24;

export type Phase = "pending_payment" | "open" | "judging" | "announced" | "cancelled";

/** Where a contest is now: live contests are open until closes_at, then judging until announced. */
export function phaseOf(c: { status: string; closes_at: string }, now: number): Phase {
  if (c.status === "live") return Date.parse(c.closes_at) > now ? "open" : "judging";
  return c.status as Phase;
}

export function timeLeftText(closesAt: string, now: number): string {
  const ms = Date.parse(closesAt) - now;
  if (ms <= 0) return "Closed";
  const days = Math.floor(ms / 864e5);
  if (days >= 2) return `${days} days left`;
  const hours = Math.max(1, Math.floor(ms / 36e5));
  return hours >= 24 ? "1 day left" : `${hours} hour${hours === 1 ? "" : "s"} left`;
}

/** Closing time for a date picked in the form: the end of that day, UK-agnostic (23:59 UTC). */
export const closesAtFor = (day: string) => `${day}T23:59:00.000Z`;
