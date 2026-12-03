import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ACTIVITY, can, roleLabel } from "@/lib/orgs/core";
import { currentUser, orgFor } from "@/lib/orgs/server";
import { OrgSettings } from "@/components/business/OrgClient";
import OrgShell from "./OrgShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Organisation | GRID Business" };

export default async function OrgOverview({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/workspace/${slug}`);
  const m = await orgFor(slug, user.id);
  if (!m) notFound();
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const [{ count: myOpen }, { count: overdue }, { count: contactCount }] = await Promise.all([
    admin.from("org_tasks").select("id", { count: "exact", head: true }).eq("org_id", m.org.id).eq("assignee_id", user.id).neq("status", "done"),
    admin.from("org_tasks").select("id", { count: "exact", head: true }).eq("org_id", m.org.id).neq("status", "done").lt("due_date", today),
    admin.from("org_contacts").select("id", { count: "exact", head: true }).eq("org_id", m.org.id),
  ]);
  const [{ data: members }, { data: log }] = await Promise.all([
    admin.from("org_members").select("user_id, role, status").eq("org_id", m.org.id),
    admin.from("org_activity").select("id, actor_id, action, subject_id, details, created_at").eq("org_id", m.org.id).order("id", { ascending: false }).limit(50),
  ]);
  const ids = [...new Set([...(log ?? []).flatMap((l) => [l.actor_id, l.subject_id])].filter(Boolean) as string[])];
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id as string, (p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) as string]));
  const card = "rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5";
  const activeCount = (members ?? []).filter((x) => x.status === "active").length;
  const invited = (members ?? []).filter((x) => x.status === "invited").length;
  return (
    <OrgShell org={m.org} role={m.role} tab="">
      <section className={card} aria-labelledby="t-h">
        <h2 id="t-h" className="font-bold">Team</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">{activeCount} {activeCount === 1 ? "person" : "people"}{invited ? `, ${invited} invited` : ""}. <Link href={`/workspace/${m.org.slug}/team`} className="font-semibold text-emerald-700 hover:underline">{can(m.role, "manage_team") ? "Manage the team" : "See the team"}</Link></p>
      </section>
      <section className={card} aria-labelledby="w-h">
        <h2 id="w-h" className="font-bold">Your work</h2>
        <div className="mt-2 grid grid-cols-3 gap-3 text-sm">
          <Link href={`/workspace/${m.org.slug}/tasks?mine=1`} className="rounded-xl bg-gray-50 dark:bg-gray-950 p-3 hover:ring-2 hover:ring-emerald-500"><span className="block text-2xl font-bold tabular-nums">{myOpen ?? 0}</span>Open tasks for you</Link>
          <Link href={`/workspace/${m.org.slug}/tasks`} className={`rounded-xl p-3 hover:ring-2 hover:ring-emerald-500 ${overdue ? "bg-red-50 text-red-900" : "bg-gray-50 dark:bg-gray-950"}`}><span className="block text-2xl font-bold tabular-nums">{overdue ?? 0}</span>Overdue tasks</Link>
          <Link href={`/workspace/${m.org.slug}/contacts`} className="rounded-xl bg-gray-50 dark:bg-gray-950 p-3 hover:ring-2 hover:ring-emerald-500"><span className="block text-2xl font-bold tabular-nums">{contactCount ?? 0}</span>Contacts</Link>
        </div>
      </section>
      <section className={card} aria-labelledby="a-h">
        <h2 id="a-h" className="font-bold">Activity</h2>
        <p className="text-xs text-gray-500">Every team change, permanently.</p>
        <ol className="mt-2 space-y-1.5 text-sm">{(log ?? []).map((l) => (
          <li key={l.id} className="flex gap-3"><span className="text-xs text-gray-500 w-32 shrink-0 tabular-nums">{new Date(l.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
            <span><b>{l.actor_id ? who.get(l.actor_id) ?? "Someone" : "GRID"}</b> {ACTIVITY[l.action] ?? l.action}{l.subject_id ? `${l.action === "task.create" ? " for" : ""} ${who.get(l.subject_id) ?? "someone"}` : ""}{(l.details as { role?: string; to?: string })?.to ? ` → ${roleLabel((l.details as { to: string }).to)}` : l.action === "member.invite" && (l.details as { role?: string })?.role ? ` as ${roleLabel((l.details as { role: string }).role)}` : ""}{(l.details as { name?: string; title?: string })?.name || (l.details as { title?: string })?.title ? `: “${(l.details as { name?: string }).name ?? (l.details as { title: string }).title}”` : ""}</span></li>
        ))}</ol>
      </section>
      {can(m.role, "manage_org") && <section className={card} aria-labelledby="s-h"><h2 id="s-h" className="font-bold mb-2">Settings</h2><OrgSettings org={m.org} canDelete={can(m.role, "delete_org")} /></section>}
    </OrgShell>
  );
}
