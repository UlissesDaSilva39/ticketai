// Rate limiting that works on Vercel, where many copies of the server run at once.
//
// When UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set, every copy
// counts in the same Upstash Redis store, so limits like "5 groups an hour" hold
// across the whole site. Without them (local dev, or before Upstash is set up),
// it falls back to the in-memory limiter, which only counts per server copy.
//
// Setup: create a free Redis database at upstash.com, then add both values in
// Vercel -> Project -> Settings -> Environment Variables.
import { noteLimit, rateLimit, resetRateLimit, type RateLimitResult } from "@/lib/rate-limit";

const URL_ = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

export const sharedRateLimitEnabled = () => !!(URL_ && TOKEN);

/** Counts one hit for `key`; allows `limit` hits per `windowMs`, shared across all servers when Upstash is configured. */
export async function rateLimitShared(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  if (!URL_ || !TOKEN) return rateLimit(key, limit, windowMs);
  const k = `rl:${key}`;
  try {
    const res = await fetch(`${URL_.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      // INCR the counter; start the window only on the first hit (NX); read how long is left.
      body: JSON.stringify([["INCR", k], ["PEXPIRE", k, String(windowMs), "NX"], ["PTTL", k]]),
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) throw new Error(`upstash ${res.status}`);
    const out = (await res.json()) as { result?: number; error?: string }[];
    const count = Number(out[0]?.result ?? 0);
    const ttl = Number(out[2]?.result ?? windowMs);
    if (count > limit) noteLimit(key);
    return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfterSec: Math.max(1, Math.ceil((ttl > 0 ? ttl : windowMs) / 1000)) };
  } catch (e) {
    // Never block real users because the limiter is down: fall back to per-server counting.
    console.error("[rate-limit-shared] falling back to memory:", (e as Error).message);
    return rateLimit(key, limit, windowMs);
  }
}

/** Clears a key everywhere, e.g. after a successful login. */
export async function resetRateLimitShared(key: string) {
  resetRateLimit(key);
  if (!URL_ || !TOKEN) return;
  await fetch(`${URL_.replace(/\/$/, "")}/del/${encodeURIComponent(`rl:${key}`)}`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, cache: "no-store", signal: AbortSignal.timeout(1500) }).catch(() => {});
}
