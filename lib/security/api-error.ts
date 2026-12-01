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
