// Plain module (safe in the browser): GRID Surveys types and where they may appear.

export type Question =
  | { id: string; type: "single"; label: string; options: string[]; required?: boolean }
  | { id: string; type: "multi"; label: string; options: string[]; max?: number; required?: boolean }
  | { id: string; type: "scale"; label: string; min: number; max: number; minLabel?: string; maxLabel?: string; required?: boolean }
  | { id: string; type: "text"; label: string; placeholder?: string; maxLength?: number; required?: boolean };

export type Survey = { id: string; slug: string; title: string; intro: string; questions: Question[]; reward_days: number };
export type Answers = Record<string, string | string[] | number>;

/** Pages where the survey card may appear (from the brief). */
const SHOW_ON = [/^\/home$/, /^\/discover(\/|$)/, /^\/u\/[^/]+$/, /^\/network(\/|$)/, /^\/connections$/, /^\/marketplace(\/|$)/, /^\/services$/, /^\/live$/, /^\/whats-on$/, /^\/events$/, /^\/djs(\/|$)/, /^\/business(\/|$)/, /^\/my-grid$/];
/** Never on sign-in, money or legal pages, even if a rule above would match. */
const NEVER_ON = /(login|signup|register|password|checkout|payment|billing|wallet|withdraw|confirm|terms|privacy|cookies|refund|admin)/;

export const surveyAllowedOn = (path: string) => !NEVER_ON.test(path) && SHOW_ON.some((r) => r.test(path));

/** Checks one set of answers against the survey. Returns an error message, or null when valid. */
export function validateAnswers(questions: Question[], a: Answers): string | null {
  for (const q of questions) {
    const v = a[q.id];
    const empty = v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
    if (empty) {
      if (q.required) return `Please answer: ${q.label}`;
      continue;
    }
    if (q.type === "single" && (typeof v !== "string" || !q.options.includes(v))) return `Choose one option for: ${q.label}`;
    if (q.type === "multi" && (!Array.isArray(v) || v.some((x) => !q.options.includes(x)) || (q.max && v.length > q.max))) return `Check your choices for: ${q.label}`;
    if (q.type === "scale" && (typeof v !== "number" || !Number.isInteger(v) || v < q.min || v > q.max)) return `Pick a number for: ${q.label}`;
    if (q.type === "text" && (typeof v !== "string" || v.length > (q.maxLength ?? 1000))) return `Your answer is too long for: ${q.label}`;
  }
  return null;
}

/** Keeps only answers to the survey's own questions. */
export const cleanAnswers = (questions: Question[], a: Answers): Answers =>
  Object.fromEntries(questions.filter((q) => a[q.id] !== undefined && a[q.id] !== "").map((q) => [q.id, typeof a[q.id] === "string" ? String(a[q.id]).trim().slice(0, 1000) : a[q.id]]));
