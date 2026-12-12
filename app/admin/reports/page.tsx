import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { reasonLabel, targetHref } from "@/lib/reports/catalog";
import ReportControls from "./ReportControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports | GRID admin" };

type Report = { id: string; reporter_id: string; target_type: string; target_id: string; target_owner_id: string | null; reason: string; details: string | null; status: string; resolution: string | null; handled_at: string | null; created_at: string };
const TABS = [{ id: "open", label: "Open" }, { id: "actioned", label: "Action taken" }, { id: "dismissed", label: "Dismissed" }] as const;
const when = (s: string) => new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// /admin is admins-only (proxy.ts). Reports from members, newest first.
export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const wanted = (await searchParams).tab;
  const tab = TABS.find((t) => t.id === wanted)?.id ?? "open";
  const admin = createAdminClient();
  const { data, error } = await admin.from("content_reports").select("*").eq("status", tab).order("created_at", { ascending: tab === "open" }).limit(200);
  const reports = (data ?? []) as Report[];
  // How many open reports each item and each owner has (repeat offenders first to the eye).
  const { data: openAll } = await admin.from("content_reports").select("target_type, target_id, target_owner_id").eq("status", "open").limit(5000);
  const perItem = new Map<string, number>(), perOwner = new Map<string, number>();
  for (const r of openAll ?? []) {
    perItem.set(`${r.target_type}:${r.target_id}`, (perItem.get(`${r.target_type}:${r.target_id}`) ?? 0) + 1);
    if (r.target_owner_id) perOwner.set(r.target_owner_id, (perOwner.get(r.target_owner_id) ?? 0) + 1);
  }
  // Reported Wall posts: show the text here so the team doesn't have to hunt for it.
  const wallIds = reports.filter((r) => r.target_type === "wall").map((r) => r.target_id);
  const { data: wallRows } = wallIds.length ? await admin.from("profile_wall").select("id, owner_id, author_id, body, removed_at, removed_by").in("id", wallIds) : { data: [] };
  const walls = new Map((wallRows ?? []).map((w) => [w.id as string, w as { owner_id: string; author_id: string; body: string; removed_at: string | null; removed_by: string | null }]));
  const ids = [...new Set([...reports.flatMap((r) => [r.reporter_id, r.target_owner_id]), ...[...walls.values()].map((w) => w.owner_id)].filter(Boolean) as string[])];
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id as string, p as { full_name: string | null; username: string | null }]));
  const name = (id: string | null) => { const p = id ? who.get(id) : null; return p ? (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username ?? "member") : "unknown"; };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/admin" className="text-sm text-gray-500 hover:underline">← Admin</Link>
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-2">Reports</h1>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Things members reported. Open the item, deal with it (for example remove the post or talk to the member), then mark it here. Reporters aren&apos;t named to the person they reported.</p>
      <nav className="mt-4 flex gap-2" aria-label="Report status">
        {TABS.map((t) => <Link key={t.id} href={`/admin/reports?tab=${t.id}`} aria-current={t.id === tab ? "page" : undefined} className={`px-4 py-1.5 rounded-full text-sm font-semibold ${t.id === tab ? "bg-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-gray-700 dark:text-gray-300"}`}>{t.label}{t.id === "open" && openAll?.length ? ` · ${openAll.length}` : ""}</Link>)}
      </nav>
      {error ? <p className="mt-6 text-sm text-gray-600">Reports aren&apos;t switched on yet: run the 20261219000000_admin_ops.sql migration.</p> : reports.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 text-center text-gray-600 dark:text-gray-400">{tab === "open" ? "No open reports. All clear." : "Nothing here yet."}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {reports.map((r) => {
            const owner = r.target_owner_id ? who.get(r.target_owner_id) : null;
            const wall = r.target_type === "wall" ? walls.get(r.target_id) : undefined;
            const wallOwner = wall ? who.get(wall.owner_id) : null;
            const href = wall ? (wallOwner?.username ? `/u/${wallOwner.username}#wall` : null) : targetHref(r.target_type, r.target_id, { username: r.target_type === "profile" ? owner?.username : null });
            const sameItem = perItem.get(`${r.target_type}:${r.target_id}`) ?? 0;
            const sameOwner = r.target_owner_id ? perOwner.get(r.target_owner_id) ?? 0 : 0;
            return (
              <li key={r.id} className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 font-bold text-xs">{reasonLabel(r.reason)}</span>
                  <span className="font-semibold text-gray-900 dark:text-white capitalize">{r.target_type}</span>
                  {href ? <Link href={href} target="_blank" rel="noopener noreferrer" className="text-emerald-700 dark:text-emerald-400 underline">Open item</Link> : <span className="text-gray-500 text-xs font-mono">{r.target_id}</span>}
                  {r.target_owner_id && <span className="text-gray-600 dark:text-gray-400">by {owner?.username ? <Link href={`/u/${owner.username}`} target="_blank" rel="noopener noreferrer" className="underline">{name(r.target_owner_id)}</Link> : name(r.target_owner_id)}</span>}
                  {r.status === "open" && sameItem > 1 && <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">{sameItem} reports on this</span>}
                  {r.status === "open" && sameOwner > 1 && <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">{sameOwner} open reports on this member</span>}
                  <span className="ml-auto text-xs text-gray-500">{when(r.created_at)} · reported by {name(r.reporter_id)}</span>
                </div>
                {wall && (
                  <div className="mt-2 rounded-lg border-l-4 border-red-300 bg-gray-50 dark:bg-zinc-800 px-3 py-2 text-sm" data-testid="report-wall-preview">
                    <p className="text-xs text-gray-500">Wall post on {name(wall.owner_id)}&apos;s profile · {!wall.removed_at ? "visible now" : wall.removed_by === wall.owner_id ? "removed by the profile owner" : wall.removed_by === wall.author_id ? "removed by the writer" : "hidden by GRID (reports)"}</p>
                    <p className="mt-0.5 text-gray-900 dark:text-white whitespace-pre-line break-words">&ldquo;{wall.body}&rdquo;</p>
                    <p className="mt-1 text-xs text-gray-500">Action taken keeps it hidden. Dismiss puts it back (unless the owner or writer removed it).</p>
                  </div>
                )}
                {r.details && <p className="mt-2 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">{r.details}</p>}
                {r.status !== "open" && <p className="mt-2 text-xs text-gray-500">{r.status === "actioned" ? "Action taken" : "Dismissed"}{r.handled_at ? ` ${when(r.handled_at)}` : ""}{r.resolution ? `: ${r.resolution}` : ""}</p>}
                <ReportControls id={r.id} status={r.status} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
