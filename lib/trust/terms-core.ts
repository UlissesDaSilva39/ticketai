// Price and fee change rules (pure: used by the server, the admin form and tests).
//  - A change can't start sooner than 30 days after it's announced.
//  - Members who joined before it starts keep the old value for 12 months after the start.

export const NOTICE_DAYS = 30;
export const LOCK_MONTHS = 12;

export type TermsSubject = "seller_fee_rate" | "gear_fee_rate" | "pro_price" | "premium_price";
export type TermsPlan = "free" | "pro" | "premium";

export type TermsChange = {
  id: string;
  subject: TermsSubject;
  plan: TermsPlan;
  old_value: number;
  new_value: number;
  effective_at: string;
  summary: string;
  created_at?: string;
  cancelled_at?: string | null;
};

export const SUBJECTS: { id: TermsSubject; label: string; kind: "rate" | "price" }[] = [
  { id: "seller_fee_rate", label: "Selling fee (Marketplace, Licensing, services)", kind: "rate" },
  { id: "gear_fee_rate", label: "Gear selling fee", kind: "rate" },
  { id: "pro_price", label: "Pro price (monthly)", kind: "price" },
  { id: "premium_price", label: "Premium price (monthly)", kind: "price" },
];

export const isSubject = (v: unknown): v is TermsSubject => SUBJECTS.some((s) => s.id === v);
export const isTermsPlan = (v: unknown): v is TermsPlan => v === "free" || v === "pro" || v === "premium";
export const isPriceSubject = (s: TermsSubject) => s === "pro_price" || s === "premium_price";
/** The plan a price change is about (fee changes name their plan themselves). */
export const planForSubject = (s: TermsSubject, plan: TermsPlan): TermsPlan => (s === "pro_price" ? "pro" : s === "premium_price" ? "premium" : plan);

const DAY = 86_400_000;

export function addMonths(d: Date, n: number) {
  const out = new Date(d.getTime());
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + n);
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, last));
  return out;
}

/** The earliest start date allowed for a change announced now. */
export const earliestStart = (now = new Date()) => new Date(now.getTime() + NOTICE_DAYS * DAY);

/** Members who joined before this change keep the old value until this date. */
export const lockEndsAt = (c: Pick<TermsChange, "effective_at">) => addMonths(new Date(c.effective_at), LOCK_MONTHS);

export function validateChange(
  input: { subject: unknown; plan: unknown; newValue: unknown; effectiveAt: unknown },
  oldValue: number | null,
  now = new Date()
): string | null {
  if (!isSubject(input.subject)) return "Pick what is changing.";
  if (!isPriceSubject(input.subject) && !isTermsPlan(input.plan)) return "Pick the plan this applies to.";
  const v = Number(input.newValue);
  if (!Number.isFinite(v) || v < 0) return "Enter the new value.";
  if (input.subject.endsWith("_rate") && v > 0.5) return "Fees are a share between 0 and 0.5 (for example 0.12 for 12%).";
  if (isPriceSubject(input.subject) && (!Number.isInteger(v) || v < 100)) return "Prices are in pence (for example 599 for £5.99).";
  if (oldValue !== null && Math.abs(v - oldValue) < 1e-9) return "That's the current value: nothing would change.";
  const t = new Date(String(input.effectiveAt ?? ""));
  if (Number.isNaN(t.getTime())) return "Pick a start date.";
  // Compare by day so "30 days from today" is accepted whatever the time.
  const minDay = Math.floor(earliestStart(now).getTime() / DAY);
  if (Math.floor(t.getTime() / DAY) < minDay) return `The start date must be at least ${NOTICE_DAYS} days away (${fmtDay(earliestStart(now))} or later).`;
  return null;
}

/** The value a member gets today. joinedAt null means a new member (no lock). */
export function valueFor(c: TermsChange, joinedAt: Date | null, now = new Date()) {
  const start = new Date(c.effective_at);
  if (now < start) return Number(c.old_value);
  if (joinedAt && joinedAt < start && now < lockEndsAt(c)) return Number(c.old_value);
  return Number(c.new_value);
}

/** Apply live changes to a plan's feature values (only fee keys are touched). */
export function applyChanges<T extends Record<string, unknown>>(features: T, tier: TermsPlan, changes: TermsChange[], joinedAt: Date | null, now = new Date()): T {
  const out = { ...features } as Record<string, unknown>;
  const relevant = changes
    .filter((c) => !c.cancelled_at && !isPriceSubject(c.subject) && c.plan === tier && c.subject in out)
    .sort((a, b) => a.effective_at.localeCompare(b.effective_at));
  for (const c of relevant) if (now >= new Date(c.effective_at)) out[c.subject] = valueFor(c, joinedAt, now);
  return out as T;
}

/** "Your price is locked until": the latest lock that protects the member, or 12 months from today. */
export function priceLockUntil(changes: TermsChange[], joinedAt: Date | null, now = new Date()) {
  let until = addMonths(now, LOCK_MONTHS);
  for (const c of changes) {
    if (c.cancelled_at || !joinedAt || joinedAt >= new Date(c.effective_at)) continue;
    const end = lockEndsAt(c);
    if (end > until) until = end;
  }
  return until;
}

export const fmtDay = (d: Date | string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

export function fmtValue(subject: TermsSubject, v: number) {
  if (isPriceSubject(subject)) return `£${(v / 100).toFixed(2)}`;
  return `${Math.round(v * 1000) / 10}%`;
}

const PLAN_NAME: Record<TermsPlan, string> = { free: "Free", pro: "Pro", premium: "Premium" };

/** One-line description, e.g. "the selling fee for Free sellers becomes 12%". */
export function describeChange(c: Pick<TermsChange, "subject" | "plan" | "new_value">) {
  const v = fmtValue(c.subject, Number(c.new_value));
  switch (c.subject) {
    case "seller_fee_rate":
      return `the selling fee for ${PLAN_NAME[c.plan]} sellers becomes ${v}`;
    case "gear_fee_rate":
      return `the gear selling fee for ${PLAN_NAME[c.plan]} sellers becomes ${v}`;
    case "pro_price":
      return `the Pro price becomes ${v} a month`;
    case "premium_price":
      return `the Premium price becomes ${v} a month`;
  }
}
