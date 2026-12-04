// Server-only: small shared checks for API routes (who is calling, and how often).
import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";
import { rateLimitShared } from "@/lib/rate-limit-shared";

export async function signedInUser() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function isGridAdmin(userId: string) {
  const { data } = await createAdminClient().from("profiles").select("role").eq("id", userId).maybeSingle();
  return data?.role === "admin";
}

/** Returns a 429 response when the caller (by account, or by network address if logged out) is over the limit. */
export async function tooMany(req: Request, name: string, limit: number, windowMs: number, userId?: string | null) {
  const who = userId ? `u:${userId}` : `ip:${clientIp(req.headers)}`;
  const r = await rateLimitShared(`${name}:${who}`, limit, windowMs);
  return r.ok ? null : NextResponse.json({ error: "Too many requests. Please wait a little and try again." }, { status: 429, headers: { "Retry-After": String(r.retryAfterSec ?? 60) } });
}

/** Constant-time check of a bearer secret (Authorization: Bearer <secret>). Secrets in URLs are not accepted. */
export function bearerMatches(req: Request, secret: string | undefined) {
  if (!secret) return false;
  const h = req.headers.get("authorization") ?? "";
  const got = Buffer.from(h.startsWith("Bearer ") ? h.slice(7) : "");
  const want = Buffer.from(secret);
  return got.length === want.length && timingSafeEqual(got, want);
}
