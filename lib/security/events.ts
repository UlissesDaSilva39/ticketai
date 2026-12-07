// Server-only: record security events (OWASP logging vocabulary) for the admin
// Security page. Never stores request bodies or attack payloads, only the event
// name, who, where from, which path and a short reason. Never throws.
import { createAdminClient } from "@/lib/supabase/admin";

export type SecurityEvent =
  | "malicious_csrf"            // a data-changing API call from another website
  | "rate_limit_exceeded"       // someone went over a request limit
  | "authz_fail_admin"          // a non-admin tried to open the admin area
  | "authn_cron_fail"           // a scheduled-job URL was called without the secret
  | "input_validation_fail"     // a request failed a strict server-side check
  | "account_deleted";          // a member deleted their account

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, n) : null);

// Don't write the same event for the same key more than once a minute (keeps an attack from flooding the log).
const recent = new Map<string, number>();

export function logSecurityEvent(e: { event: SecurityEvent; userId?: string | null; ip?: string | null; path?: string | null; detail?: string | null }) {
  try {
    const key = `${e.event}|${e.userId ?? ""}|${e.ip ?? ""}|${e.path ?? ""}`;
    const now = Date.now();
    if ((recent.get(key) ?? 0) > now - 60_000) return;
    recent.set(key, now);
    if (recent.size > 5000) for (const [k, t] of recent) if (t < now - 60_000) recent.delete(k);
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    void Promise.resolve(createAdminClient().from("security_events").insert({
      event: e.event, user_id: e.userId ?? null, ip: clip(e.ip, 64), path: clip(e.path, 200), detail: clip(e.detail, 300),
    })).then(({ error }) => { if (error && !/does not exist|Could not find the table/i.test(error.message)) console.error("[security_events]", error.message); }, () => undefined);
  } catch { /* logging must never break a request */ }
}
