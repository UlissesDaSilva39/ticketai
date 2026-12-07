import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { kindLabel, gbp } from "@/lib/promote/pitch";
import ReviewerAction from "./ReviewerAction";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reviewers | GRID admin" };

// /admin is admins-only (proxy.ts). Reviewers taking pitches; verification requests first.
export default async function ReviewersAdmin() {
  const admin = createAdminClient();
  const { data, error } = await admin.from("reviewers").select("user_id, headline, kind, reach, link_url, price_pence, verified, verify_requested_at, active").order("verify_requested_at", { ascending: false, nullsFirst: false }).limit(300);
  const rows = data ?? [];
  const ids = rows.map((r) => r.user_id as string);
  const { data: ppl } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] };
  const name = (id: string) => { const p = (ppl ?? []).find((x) => x.id === id); return p ? ((p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) as string) : id.slice(0, 8); };
  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/admin" className="text-sm text-gray-500 hover:underline">← Admin</Link>
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-2">Reviewers</h1>
      <p className="text-sm text-gray-500 mt-1">Open each link and check the playlist, station or site is real and belongs to them before verifying.</p>
      {error && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Run the promote SQL in Supabase first.</p>}
      <div className="mt-6 overflow-x-auto rounded-xl border border-gray-200 bg-white dark:bg-zinc-900 dark:border-zinc-800">
        <table className="w-full text-sm" data-testid="reviewers-table">
          <thead><tr className="text-left text-xs uppercase text-gray-500"><th className="p-3">Reviewer</th><th className="p-3">Type</th><th className="p-3">Link</th><th className="p-3">Price</th><th className="p-3">Status</th><th className="p-3"></th></tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={6} className="p-4 text-gray-500">No reviewers yet.</td></tr> : rows.map((r) => (
              <tr key={r.user_id as string} className="border-t border-gray-100 dark:border-zinc-800">
                <td className="p-3"><b>{name(r.user_id as string)}</b><span className="block text-xs text-gray-500">{r.headline as string}</span></td>
                <td className="p-3">{kindLabel(r.kind as string)}{r.reach ? ` · ${r.reach}` : ""}</td>
                <td className="p-3">{r.link_url ? <a href={r.link_url as string} target="_blank" rel="noopener noreferrer nofollow" className="text-emerald-700 underline break-all">{String(r.link_url).slice(0, 40)}</a> : "-"}</td>
                <td className="p-3">{gbp(Number(r.price_pence) || 199)}</td>
                <td className="p-3 text-xs">{r.verified ? "Verified" : r.verify_requested_at ? <b className="text-amber-700">Asked to verify</b> : "Not verified"}{r.active ? "" : " · paused"}</td>
                <td className="p-3 whitespace-nowrap space-x-1">{r.verified ? <ReviewerAction id={r.user_id as string} action="unverify" label="Remove badge" /> : <ReviewerAction id={r.user_id as string} action="verify" label="Verify" />}{r.active && <ReviewerAction id={r.user_id as string} action="pause" label="Pause" />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
