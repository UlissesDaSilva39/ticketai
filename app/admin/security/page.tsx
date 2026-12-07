import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Security events | GRID admin" };

type Row = { id: number; event: string; user_id: string | null; ip: string | null; path: string | null; detail: string | null; created_at: string };
const dayAgo = () => new Date(Date.now() - 864e5).toISOString();
const EVENTS: Record<string, string> = {
  malicious_csrf: "Cross-site request blocked",
  rate_limit_exceeded: "Rate limit hit",
  authz_fail_admin: "Non-admin tried the admin area",
  authn_cron_fail: "Scheduled job called without the secret",
  input_validation_fail: "Request failed a strict check",
  account_deleted: "Account deleted",
};

// /admin is admins-only (proxy.ts). Security events, newest first, with 24-hour counts per type.
export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const sp = await searchParams;
  const event = sp.event && sp.event in EVENTS ? sp.event : "";
  const admin = createAdminClient();
  let q = admin.from("security_events").select("*").order("id", { ascending: false }).limit(200);
  if (event) q = q.eq("event", event);
  const since = dayAgo();
  const [{ data, error }, { data: day }] = await Promise.all([q, admin.from("security_events").select("event").gte("created_at", since).limit(5000)]);
  const rows = (data ?? []) as Row[];
  const counts = Object.keys(EVENTS).map((k) => ({ k, n: (day ?? []).filter((r) => r.event === k).length }));
  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/admin" className="text-sm text-gray-500 hover:underline">← Admin</Link>
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-2">Security events</h1>
      <p className="text-sm text-gray-500 mt-1">Only event names, accounts, network addresses and paths are kept, never request contents.</p>
      {error && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">The security log isn&apos;t set up yet. Run the security_events SQL in Supabase.</p>}
      <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3" data-testid="security-counts">
        {counts.map(({ k, n }) => (
          <Link key={k} href={event === k ? "/admin/security" : `/admin/security?event=${k}`} className={`rounded-xl border p-3 ${event === k ? "border-emerald-600 bg-emerald-50" : "border-gray-200 bg-white dark:bg-zinc-900 dark:border-zinc-800"}`}>
            <b className={`block text-2xl ${n > 0 && k !== "account_deleted" ? "text-red-700" : "text-gray-900 dark:text-white"}`}>{n}</b>
            <span className="text-xs text-gray-600 dark:text-gray-400">{EVENTS[k]} · last 24h</span>
          </Link>
        ))}
      </div>
      <div className="mt-6 overflow-x-auto rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <table className="w-full text-sm" data-testid="security-table">
          <thead><tr className="text-left text-xs uppercase text-gray-500"><th className="p-3">When</th><th className="p-3">Event</th><th className="p-3">Where</th><th className="p-3">Who / from</th><th className="p-3">Detail</th></tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={5} className="p-4 text-gray-500">Nothing logged{event ? " for this type" : ""}.</td></tr> : rows.map((r) => (
              <tr key={r.id} className="border-t border-gray-100 dark:border-zinc-800">
                <td className="p-3 whitespace-nowrap">{new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Europe/London" })}</td>
                <td className="p-3">{EVENTS[r.event] ?? r.event}</td>
                <td className="p-3 font-mono text-xs">{r.path ?? "-"}</td>
                <td className="p-3 font-mono text-xs">{r.user_id ? r.user_id.slice(0, 8) : "-"}{r.ip ? ` · ${r.ip}` : ""}</td>
                <td className="p-3 text-xs text-gray-600 dark:text-gray-400">{r.detail ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
