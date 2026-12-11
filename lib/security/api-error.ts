// One place that turns errors into safe API responses.
//
// The full error (message, stack, database code) is logged on the server, where
// only GRID's team can see it (Vercel logs; Sentry too once SENTRY_DSN is set and
// @sentry/nextjs is installed — see reportError). The caller only ever gets a
// short, generic message, never a stack trace or table/column names.
import { NextResponse } from "next/server";

/** An error that is safe to show: a status code plus a plain message. */
export class HttpError extends Error {
  constructor(public status: number, public publicMessage: string) {
    super(publicMessage);
  }
}

export const GENERIC_ERROR = "An unexpected error occurred";

/** Sends the full error to private logs. Hook point for Sentry or another service. */
export function reportError(e: unknown, where: string) {
  const err = e instanceof Error ? { name: e.name, message: e.message, stack: e.stack } : e;
  console.error(`[api error] ${where}`, err);
  const g = globalThis as { Sentry?: { captureException: (e: unknown, ctx?: unknown) => void } };
  g.Sentry?.captureException(e, { tags: { where } });
}

/** Use in catch blocks: `catch (e) { return apiError(e, "POST /api/x") }`. */
export function apiError(e: unknown, where: string) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.publicMessage }, { status: e.status });
  const ref = Math.random().toString(36).slice(2, 10);
  reportError(e, `${where} ref=${ref}`);
  return NextResponse.json({ error: GENERIC_ERROR, ref }, { status: 500 });
}

// Words that only appear in internal errors (database, network, code, keys). Messages
// containing them are never shown to users.
const INTERNAL = /relation|column|constraint|violat|duplicate key|syntax|PGRST|JWT|permission denied|row[- ]level|schema|policy|function |procedure|operator|uuid|Unexpected token|JSON|ECONN|ENOTFOUND|EAI_AGAIN|fetch failed|socket|timed? ?out|stack|node_modules|\bat \/|sk_|whsec_|api[_ ]?key|secret|token|supabase|postgres|stripe|resend|undefined|null\b|NaN|Cannot |is not a function|is not defined|TypeError|ReferenceError|status code|\b[45]\d\d\b|\.env/i;

/**
 * A message that is safe to send to the browser. Database, network and code errors are
 * replaced by `fallback` (and logged privately); short plain messages that GRID wrote
 * for people, like "Not enough coins", are kept.
 */
export function safeMessage(e: unknown, fallback = "Something went wrong. Please try again.", where = "api") {
  if (e instanceof HttpError) return e.publicMessage;
  const isPlainError = e instanceof Error && e.name === "Error" && e.constructor === Error;
  const msg = e instanceof Error ? e.message : "";
  if (isPlainError && msg && msg.length <= 160 && !INTERNAL.test(msg) && !/[{}<>`$]/.test(msg)) return msg;
  if (e) reportError(e, where);
  return fallback;
}

/**
 * A database write failed: log the real error (code, message, details) privately and give the
 * person a clear reason they can act on. Missing tables/columns mean a migration wasn't run;
 * that's logged loudly as SETUP NEEDED so it's easy to spot in Vercel's logs.
 */
export function dbFailure(error: { code?: string; message?: string; details?: string | null; hint?: string | null } | null | undefined, where: string, fallback: string, links?: Record<string, string>): { message: string; status: number } {
  const code = error?.code ?? "";
  const missing = ["42P01", "42703", "PGRST205", "PGRST204", "PGRST200"].includes(code);
  console.error(`[db error]${missing ? " SETUP NEEDED (run the SQL for this feature)" : ""} ${where}`, { code, message: error?.message, details: error?.details, hint: error?.hint });
  if (missing) return { message: "This feature isn't switched on yet. Please try again later.", status: 503 };
  if (code === "23514") return { message: "Some details aren't allowed. Check the price, dates and description, then try again.", status: 400 };
  if (code === "23503") {
    // Name the missing link when the caller knows it (e.g. buyer_id -> "Maya's account isn't active").
    const col = /Key \(([a-z_]+)\)/i.exec(`${error?.details ?? ""} ${error?.message ?? ""}`)?.[1];
    if (col && links?.[col]) return { message: links[col], status: 409 };
    return { message: "Something this needs no longer exists. Refresh the page and try again.", status: 409 };
  }
  if (code === "23505") return { message: "This already exists.", status: 409 };
  return { message: fallback, status: 500 };
}
