// Reusable security wrapper for API routes and Server Actions.
//
//   export const POST = withAuth({ body: z.object({ bio: z.string().max(500) }) }, async ({ user, body }) => { ... });
//   export const PATCH = withAuth({ role: "admin" }, handler);
//   await requireOwner("profiles", id, user.id, "id");          // 403 unless they own the row
//   export const updateBio = secureAction(schema, async ({ user, input }) => { ... });   // Server Action
//
// It: (1) verifies the Supabase session on the server (getUser() asks Supabase,
// so forged or expired cookies fail), (2) checks the role, (3) validates the
// JSON body/query with Zod in strict mode (unknown fields are rejected),
// (4) applies a rate limit, and (5) turns any crash into a generic error.
// Server-only module: never import this from a "use client" file.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { User } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth/require-admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { apiError, HttpError } from "@/lib/security/api-error";

export type Role = "user" | "admin";

type Opts<B extends z.ZodType | undefined, Q extends z.ZodType | undefined> = {
  /** Who may call it. "user" (default) = any signed-in member; "admin" = site admins only. */
  role?: Role;
  /** Zod schema for the JSON body. Use z.object({...}) — it is made strict automatically. */
  body?: B;
  /** Zod schema for the URL query (?a=b). */
  query?: Q;
  /** e.g. { name: "profile-edit", limit: 20, windowMs: 3_600_000 } — counted per user. */
  rateLimit?: { name: string; limit: number; windowMs: number };
  /** Allow signed-out callers (user will be null). Default false. */
  public?: boolean;
};

type Ctx<B, Q, P> = { req: NextRequest; user: User; body: B; query: Q; params: P };
type Infer<T> = T extends z.ZodType ? z.infer<T> : undefined;

const strict = <T extends z.ZodType | undefined>(s: T): T => (s instanceof z.ZodObject ? (s.strict() as unknown as T) : s);

/** Verifies the session server-side. Returns null when signed out or the token is invalid/expired. */
export async function sessionUser(): Promise<User | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.getUser();
  return error ? null : data.user;
}

export function withAuth<B extends z.ZodType | undefined = undefined, Q extends z.ZodType | undefined = undefined, P = Record<string, string>>(
  opts: Opts<B, Q>,
  handler: (ctx: Ctx<Infer<B>, Infer<Q>, P>) => Promise<Response> | Response
) {
  const bodySchema = strict(opts.body);
  const querySchema = strict(opts.query);
  return async (req: NextRequest, route?: { params?: Promise<P> }): Promise<Response> => {
    try {
      const user = await sessionUser();
      if (!user && !opts.public) throw new HttpError(401, "Please log in.");
      if (opts.role === "admin" && !(user && (await isAdmin(user.id)))) throw new HttpError(403, "You don't have access to this.");
      if (opts.rateLimit) {
        const who = user?.id ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
        const rl = await rateLimitShared(`${opts.rateLimit.name}:${who}`, opts.rateLimit.limit, opts.rateLimit.windowMs);
        if (!rl.ok) return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
      }

      let body: unknown = undefined;
      if (bodySchema) {
        const raw = await req.json().catch(() => undefined);
        const parsed = bodySchema.safeParse(raw);
        if (!parsed.success) return NextResponse.json({ error: "Some details aren't valid.", fields: fieldErrors(parsed.error) }, { status: 400 });
        body = parsed.data;
      }
      let query: unknown = undefined;
      if (querySchema) {
        const parsed = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
        if (!parsed.success) return NextResponse.json({ error: "Some details aren't valid.", fields: fieldErrors(parsed.error) }, { status: 400 });
        query = parsed.data;
      }
      const params = ((await route?.params) ?? {}) as P;
      return await handler({ req, user: user as User, body: body as Infer<B>, query: query as Infer<Q>, params });
    } catch (e) {
      return apiError(e, `${req.method} ${req.nextUrl.pathname}`);
    }
  };
}

/**
 * Throws 403 unless `userId` owns row `id` of `table` (column `ownerColumn`, default "user_id").
 * Uses the service client so the check works even when RLS hides the row.
 */
export async function requireOwner(table: string, id: string, userId: string, ownerColumn = "user_id", idColumn = "id") {
  const { data, error } = await createAdminClient().from(table).select(ownerColumn).eq(idColumn, id).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Not found.");
  if ((data as unknown as Record<string, unknown>)[ownerColumn] !== userId) throw new HttpError(403, "You can only change your own things.");
}

/** Server Action wrapper: verifies the session, validates input with Zod (strict), hides internal errors. */
export function secureAction<S extends z.ZodType, R>(schema: S, fn: (ctx: { user: User; input: z.infer<S> }) => Promise<R>, opts: { role?: Role } = {}) {
  const s = strict(schema);
  return async (input: unknown): Promise<{ ok: true; data: R } | { ok: false; error: string; fields?: Record<string, string> }> => {
    try {
      const user = await sessionUser();
      if (!user) return { ok: false, error: "Please log in." };
      if (opts.role === "admin" && !(await isAdmin(user.id))) return { ok: false, error: "You don't have access to this." };
      const parsed = s.safeParse(input);
      if (!parsed.success) return { ok: false, error: "Some details aren't valid.", fields: fieldErrors(parsed.error) };
      return { ok: true, data: await fn({ user, input: parsed.data }) };
    } catch (e) {
      if (e instanceof HttpError) return { ok: false, error: e.publicMessage };
      console.error("[server action]", e);
      return { ok: false, error: "An unexpected error occurred" };
    }
  };
}

function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[i.path.join(".") || "_"] ??= i.message;
  return out;
}
