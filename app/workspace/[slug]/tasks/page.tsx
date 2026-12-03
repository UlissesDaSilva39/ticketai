import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { TASK_STATUS } from "@/lib/orgs/crm";
import { currentUser, orgFor } from "@/lib/orgs/server";
import { activeTeam } from "@/lib/orgs/people";
import { doneCutoff, sortTasks, toView, type TaskRowDb } from "@/lib/orgs/tasks-view";
import { TaskForm, TaskRow } from "@/components/business/CrmClient";
import OrgShell from "../OrgShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tasks | GRID Business" };

export default async function TasksPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ mine?: string }> }) {
  const { slug } = await params;
  const mine = (await searchParams).mine === "1";
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/workspace/${slug}/tasks`);
  const m = await orgFor(slug, user.id);
  if (!m) notFound();
  const admin = createAdminClient();
  let q = admin.from("org_tasks").select("id, title, status, priority, due_date, assignee_id, contact_id, created_by, completed_at").eq("org_id", m.org.id).limit(1000);
  if (mine) q = q.eq("assignee_id", user.id);
  const [{ data: rows, error }, team, { data: contacts }] = await Promise.all([q, activeTeam(m.org.id), admin.from("org_contacts").select("id, name").eq("org_id", m.org.id).order("name").limit(1000)]);
  const names = new Map(team.map((p) => [p.id, p.name]));
  const cmap = new Map((contacts ?? []).map((c) => [c.id as string, c.name as string]));
  const editable = can(m.role, "edit");
  // Done column: only the last 30 days, so the board stays tidy.
  const cutoff = doneCutoff(30);
  const all = sortTasks(((rows ?? []) as (TaskRowDb & { completed_at: string | null })[]).filter((t) => t.status !== "done" || (t.completed_at ?? "") >= cutoff));
  const chip = (on: boolean) => `px-3 py-1.5 rounded-full text-sm font-semibold ${on ? "bg-emerald-600 text-white" : "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300"}`;
  return (
    <OrgShell org={m.org} role={m.role} tab="tasks">
      {error ? <p className="text-sm text-gray-600">Tasks are being switched on. Please check back soon.</p> : (
        <>
          <nav aria-label="Whose tasks" className="flex gap-2"><Link href={`/workspace/${slug}/tasks`} className={chip(!mine)}>Everyone</Link><Link href={`/workspace/${slug}/tasks?mine=1`} className={chip(mine)}>Mine</Link></nav>
          {editable && <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4"><TaskForm orgId={m.org.id} team={team} contacts={[...cmap].map(([id, name]) => ({ id, name }))} /></div>}
          <div className="grid md:grid-cols-3 gap-4">
            {TASK_STATUS.map((s) => {
              const col = toView(all.filter((t) => t.status === s.id), names, cmap, user.id, m.role);
              return (
                <section key={s.id} aria-labelledby={`col-${s.id}`} className="rounded-2xl bg-gray-100/70 dark:bg-gray-900/60 p-3">
                  <h2 id={`col-${s.id}`} className="text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">{s.label} <span className="font-normal text-gray-500">({col.length})</span></h2>
                  <ul className="space-y-2">{col.length === 0 ? <li className="text-xs text-gray-500 px-1">Nothing here.</li> : col.map((t) => <TaskRow key={t.id} orgId={m.org.id} slug={slug} t={t} editable={editable} />)}</ul>
                </section>
              );
            })}
          </div>
          <p className="text-xs text-gray-500">Done shows the last 30 days. Tasks given to someone send them a notification.</p>
        </>
      )}
    </OrgShell>
  );
}
