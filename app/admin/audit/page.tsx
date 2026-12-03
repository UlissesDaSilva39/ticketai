import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log | GRID admin" };

type Entry = { id: number; admin_id: string | null; action: string; target_type: string | null; target_id: string | null; details: Record<string, unknown>; created_at: string };
const PAGE = 100;

// /admin is admins-only (proxy.ts). Permanent list of admin actions, newest first.
export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; before?: string }> }) {
  const sp = await searchParams;
  const action = /^[a-z_.]{1,80}$/.test(sp.action ?? "") ? sp.action! : "";
  const before = /^\d+$/.test(sp.before ?? "") ? Number(sp.before) : null;
  const admin = createAdminClient();
  let q = admin.from("admin_audit_log").select("*").order("id", { ascending: false }).limit(PAGE);
  if (action) q = q.like("action", `${action}%`);
  if (before) q = q.lt("id", before);
  const { data, error } = await q;
  const rows = (data ?? []) as Entry[];
  const ids = [...new Set(rows.map((r) => r.admin_id).filter(Boolean) as string[])];
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id as string, (p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) as string]));
  const groups = ["report", "gear_order", "service_order", "withdrawal", "ad", "promoter_payout", "support", "survey", "contact_message"];
  const detail = (d: Record<string, unknown>) => Object.entries(d ?? {}).filter(([, v]) => v !== null && v !== "" && v !== undefined).map(([k, v]) => `${k.replace(/_/g, " ")}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ");

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/admin" className="text-sm text-gray-500 hover:underline">← Admin</Link>
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-2">Audit log</h1>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Every admin action, newest first. Entries are permanent: they can&apos;t be edited or deleted, even by admins.</p>
      <nav className="mt-4 flex flex-wrap gap-2 text-xs" aria-label="Filter">
        <Link href="/admin/audit" className={`px-3 py-1 rounded-full font-semibold ${!action ? "bg-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800"}`}>All</Link>
        {groups.map((g) => <Link key={g} href={`/admin/audit?action=${g}`} className={`px-3 py-1 rounded-full font-semibold ${action === g ? "bg-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800"}`}>{g.replace(/_/g, " ")}</Link>)}
      </nav>
      {error ? <p className="mt-6 text-sm text-gray-600">The audit log isn&apos;t switched on yet: run the 20261219000000_admin_ops.sql migration.</p> : rows.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 text-center text-gray-600 dark:text-gray-400">No admin actions recorded yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 border-b border-gray-100 dark:border-zinc-800"><th className="p-3 font-semibold">When</th><th className="p-3 font-semibold">Admin</th><th className="p-3 font-semibold">Action</th><th className="p-3 font-semibold">Item</th><th className="p-3 font-semibold">Details</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-gray-50 dark:border-zinc-800/60 align-top">
                  <td className="p-3 whitespace-nowrap tabular-nums text-gray-600 dark:text-gray-400">{new Date(r.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                  <td className="p-3 whitespace-nowrap">{r.admin_id ? who.get(r.admin_id) ?? r.admin_id.slice(0, 8) : "–"}</td>
                  <td className="p-3 font-semibold text-gray-900 dark:text-white whitespace-nowrap">{r.action}</td>
                  <td className="p-3 text-xs font-mono text-gray-600 dark:text-gray-400">{r.target_type}{r.target_id ? ` ${r.target_id.slice(0, 12)}` : ""}</td>
                  <td className="p-3 text-xs text-gray-600 dark:text-gray-400 max-w-sm break-words">{detail(r.details)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length === PAGE && <Link href={`/admin/audit?${action ? `action=${action}&` : ""}before=${rows[rows.length - 1].id}`} className="mt-4 inline-block text-sm font-semibold text-emerald-700 hover:underline">Older entries →</Link>}
    </div>
  );
}
