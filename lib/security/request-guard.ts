// Pure check (unit-tested): should a data-changing API request be refused as a
// cross-site request (CSRF)? Browsers always send Origin and/or Sec-Fetch-Site on
// cross-site POSTs, so a request from another website is refused. Server-to-server
// calls (Stripe webhooks, Vercel cron) send neither and are allowed through; they
// are protected by their own signatures and secrets.

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);
const EXEMPT = [/^\/api\/stripe\/webhook$/, /^\/api\/webhooks\//, /^\/api\/cron\//];

export function csrfReason(method: string, path: string, headers: Headers, host: string, extraOrigins: string[] = []): string | null {
  if (SAFE.has(method.toUpperCase())) return null;
  if (EXEMPT.some((r) => r.test(path))) return null;
  const site = headers.get("sec-fetch-site");
  if (site === "cross-site") return "sec-fetch-site cross-site";
  const origin = headers.get("origin");
  if (!origin || origin === "null") return origin === "null" ? "opaque origin" : null;
  let o: URL;
  try { o = new URL(origin); } catch { return "bad origin"; }
  if (o.host === host) return null;
  if (extraOrigins.some((x) => { try { return new URL(x).host === o.host; } catch { return false; } })) return null;
  return `origin ${o.host}`;
}
