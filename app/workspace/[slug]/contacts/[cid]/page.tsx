import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Mail, Phone, Globe } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { CONTACT_KINDS, CONTACT_STATUS, label, LOG_KINDS, UUID } from "@/lib/orgs/crm";
import { currentUser, orgFor } from "@/lib/orgs/server";
import { activeTeam } from "@/lib/orgs/people";
import { sortTasks, toView, type TaskRowDb } from "@/lib/orgs/tasks-view";
import { ContactForm, DeleteContact, LogForm, TaskForm, TaskRow } from "@/components/business/CrmClient";
import OrgShell from "../../OrgShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contact | GRID Business" };

export default async function ContactPage({ params }: { params: Promise<{ slug: string; cid: string }> }) {
  const { slug, cid } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/workspace/${slug}/contacts/${cid}`);
  const m = await orgFor(slug, user.id);
  if (!m || !UUID.test(cid)) notFound();
  const admin = createAdminClient();
  const { data: c } = await admin.from("org_contacts").select("*").eq("id", cid).eq("org_id", m.org.id).maybeSingle();
  if (!c) notFound();
  const [{ data: log }, { data: tasks }, team] = await Promise.all([
    admin.from("org_contact_log").select("id, author_id, kind, body, created_at").eq("contact_id", cid).order("id", { ascending: false }).limit(100),
    admin.from("org_tasks").select("id, title, status, priority, due_date, assignee_id, contact_id, created_by").eq("contact_id", cid).limit(200),
    activeTeam(m.org.id),
  ]);
  const names = new Map(team.map((p) => [p.id, p.name]));
  const editable = can(m.role, "edit");
  const card = "rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5";
  const views = toView(sortTasks((tasks ?? []) as TaskRowDb[]), names, new Map([[cid, c.name]]), user.id, m.role);
  return (
    <OrgShell org={m.org} role={m.role} tab="contacts">
      <Link href={`/workspace/${slug}/contacts`} className="text-sm text-gray-500 hover:underline">&larr; All contacts</Link>
      <section className={card} aria-labelledby="c-h">
        <h2 id="c-h" className="text-2xl font-bold text-gray-900 dark:text-white">{c.name}</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">{[c.company, label(CONTACT_KINDS, c.kind), c.city, label(CONTACT_STATUS, c.status)].filter(Boolean).join(" · ")}</p>
        <p className="mt-2 flex flex-wrap gap-3 text-sm">
          {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 text-emerald-700 hover:underline"><Mail className="w-4 h-4" aria-hidden="true" />{c.email}</a>}
          {c.phone && <a href={`tel:${String(c.phone).replace(/[^0-9+]/g, "")}`} className="inline-flex items-center gap-1 text-emerald-700 hover:underline"><Phone className="w-4 h-4" aria-hidden="true" />{c.phone}</a>}
          {c.website && <a href={c.website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-emerald-700 hover:underline"><Globe className="w-4 h-4" aria-hidden="true" />Website</a>}
        </p>
        {c.notes && <p className="mt-2 text-sm whitespace-pre-line text-gray-700 dark:text-gray-300">{c.notes}</p>}
      </section>
      <section className={card} aria-labelledby="l-h">
        <h2 id="l-h" className="font-bold">History</h2>
        <p className="text-xs text-gray-500">Calls, emails and meetings update &ldquo;last contact&rdquo;.</p>
        {editable && <div className="mt-3"><LogForm orgId={m.org.id} contactId={cid} /></div>}
        <ol className="mt-3 space-y-2 text-sm">{(log ?? []).length === 0 ? <li className="text-gray-500">Nothing logged yet.</li> : (log ?? []).map((l) => (
          <li key={l.id} className="flex gap-3"><span className="text-xs text-gray-500 w-28 shrink-0 tabular-nums">{new Date(l.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span><span><span className="text-[11px] font-bold uppercase text-emerald-700 mr-1">{label(LOG_KINDS, l.kind)}</span>{l.body} <span className="text-xs text-gray-500">({l.author_id ? names.get(l.author_id) ?? "Former member" : "GRID"})</span></span></li>
        ))}</ol>
      </section>
      <section className={card} aria-labelledby="t-h">
        <h2 id="t-h" className="font-bold mb-2">Tasks</h2>
        {editable && <TaskForm orgId={m.org.id} team={team} contacts={[]} contactId={cid} />}
        <ul className="mt-3 space-y-2">{views.length === 0 ? <li className="text-sm text-gray-500">No tasks for this contact.</li> : views.map((t) => <TaskRow key={t.id} orgId={m.org.id} slug={slug} t={t} editable={editable} />)}</ul>
      </section>
      {editable && <section className={card} aria-labelledby="e-h"><h2 id="e-h" className="font-bold mb-2">Edit details</h2><ContactForm orgId={m.org.id} slug={slug} team={team} initial={c} /></section>}
      {can(m.role, "manage_team") && <DeleteContact orgId={m.org.id} slug={slug} id={cid} />}
    </OrgShell>
  );
}
