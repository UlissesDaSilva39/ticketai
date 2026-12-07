import { NextResponse } from "next/server";
import { isPublicPath } from "@/lib/access";
import type { NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { csrfReason } from "@/lib/security/request-guard";
import { logSecurityEvent } from "@/lib/security/events";

async function isAdmin(userId: string) {
  const { data } = await createAdminClient()
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  return data?.role === "admin";
}

// Next.js 16: this file replaces middleware.ts (same behaviour, new name).
const IS_PROD = process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENV === "production";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_WS = SUPABASE_URL.replace(/^http/, "ws");

// Content-Security-Policy: only our own scripts plus Stripe; embeds limited to the
// players we use. 'unsafe-inline' is needed for Next's inline bootstrap scripts
// (a nonce-based policy would be the next step up); 'unsafe-eval' only in dev.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${IS_PROD ? "" : " 'unsafe-eval'"} https://js.stripe.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  `connect-src 'self' ${SUPABASE_URL} ${SUPABASE_WS} https://api.stripe.com${IS_PROD ? "" : " ws: wss:"}`,
  "frame-src https://open.spotify.com https://www.youtube.com https://www.youtube-nocookie.com https://player.twitch.tv https://w.soundcloud.com https://js.stripe.com https://hooks.stripe.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(IS_PROD ? ["upgrade-insecure-requests"] : []),
].join("; ");

// Which pages need login is decided by the allow list in lib/access.ts:
// marketing, account, legal and shared links are public; everything else,
// including any page added later, sends logged-out visitors to /login.

function matches(pathname: string, paths: string[]) {
  return paths.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

function withSecurityHeaders(res: NextResponse) {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  res.headers.set("Content-Security-Policy", CSP);
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  if (IS_PROD) {
    res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
  return res;
}

// Websites (besides our own) allowed to call the API from a browser, e.g. a staging domain.
const EXTRA_ORIGINS = [process.env.NEXT_PUBLIC_ALLOWED_ORIGINS, process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_APP_URL]
  .flatMap((v) => (v ?? "").split(",")).map((v) => v.trim()).filter(Boolean);

/** API requests: refuse cross-site data changes (CSRF) and cap data-changing calls per network address. */
async function guardApi(req: NextRequest, pathname: string) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const ip = clientIp(req.headers);
  const reason = csrfReason(req.method, pathname, req.headers, host, EXTRA_ORIGINS);
  if (reason) {
    logSecurityEvent({ event: "malicious_csrf", ip, path: pathname, detail: reason });
    return NextResponse.json({ error: "This request isn't allowed." }, { status: 403, headers: { "X-Content-Type-Options": "nosniff" } });
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !/^\/api\/(stripe\/webhook|webhooks\/|cron\/)/.test(pathname)) {
    // A backstop across every server copy (each route also has its own, tighter limits).
    const r = await rateLimitShared(`api-write:${ip}`, 300, 60_000);
    if (!r.ok) {
      logSecurityEvent({ event: "rate_limit_exceeded", ip, path: pathname, detail: "300 writes a minute" });
      return NextResponse.json({ error: "Too many requests. Please wait a little and try again." }, { status: 429, headers: { "Retry-After": String(r.retryAfterSec) } });
    }
  }
  const res = NextResponse.next();
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) return guardApi(req, pathname);
  let res = NextResponse.next({ request: req });

  // Refresh the Supabase session on every page request so server components
  // (which can't write cookies) always see a valid, non-expired session.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Logged-in members don't see the log-in / sign-up pages again until they log out:
  // send them on to where they were going (same-site paths only), or their home feed.
  if (user && req.method === "GET" && matches(pathname, ["/login", "/signup", "/register"])) {
    const next = req.nextUrl.searchParams.get("redirect") ?? req.nextUrl.searchParams.get("next");
    const safe = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") && !matches(next.split("?")[0], ["/login", "/signup", "/register"]) ? next : "/home";
    return withSecurityHeaders(NextResponse.redirect(new URL(safe, req.url)));
  }

  if (!user && !isPublicPath(pathname)) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("redirect", pathname);
    return withSecurityHeaders(NextResponse.redirect(loginUrl));
  }

  // Admin area: logged in is not enough, the profile must have role = 'admin'.
  if (user && matches(pathname, ["/admin"]) && !(await isAdmin(user.id))) {
    logSecurityEvent({ event: "authz_fail_admin", userId: user.id, ip: clientIp(req.headers), path: pathname });
    return withSecurityHeaders(NextResponse.redirect(new URL("/unauthorized", req.url)));
  }

  return withSecurityHeaders(res);
}

export const config = {
  // Pages get the login gate and security headers; /api gets the CSRF and rate checks only.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
