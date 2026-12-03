import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Download, Search } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { CONTACT_KINDS, CONTACT_STATUS, label } from "@/lib/orgs/crm";
import { currentUser, orgFor } from "@/lib/orgs/server";
import { activeTeam } from "@/lib/orgs/people";
import { ContactForm } from "@/components/business/CrmClient";
import OrgShell from "../OrgShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contacts | GRID Business" };
const TONE: Record<string, string> = { blue: "bg-blue-50 text-blue-800", amber: "bg-amber-50 text-amber-900", emerald: "bg-emerald-50 text-emerald-800", gray: "bg-gray-100 text-gray-700" };

export default async function ContactsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; kind?: string; status?: string; tag?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/workspace/${slug}/contacts`);
  const m = await orgFor(slug, user.id);
  if (!m) notFound();
  const kind = CONTACT_KINDS.find((k) => k.id === sp.kind)?.id ?? "";
  const status = CONTACT_STATUS.find((k) => k.id === sp.status)?.id ?? "";
  const q = (sp.q ?? "").replace(/[%_,()*\\]/g, " ").trim().slice(0, 60);
  const tag = (sp.tag ?? "").toLowerCase().replace(/[^a-z0-9 &-]/g, "").slice(0, 30);
  const admin = createAdminClient();
  let query = admin.from("org_contacts").select("id, name, company, kind, status, email, city, tags, owner_id, last_contacted_at").eq("org_id", m.org.id).order("name").limit(500);
  if (kind) query = query.eq("kind", kind);
  if (status) query = query.eq("status", status);
  if (tag) query = query.contains("tags", [tag]);
  if (q) query = query.or(`name.ilike.%${q}%,company.ilike.%${q}%,email.ilike.%${q}%,city.ilike.%${q}%`);
  const [{ data: rows, error }, team] = await Promise.all([query, activeTeam(m.org.id)]);
  const names = new Map(team.map((p) => [p.id, p.name]));
  const editable = can(m.role, "edit");
  const href = (o: Record<string, string>) => { const p = new URLSearchParams({ ...(q ? { q } : {}), ...(kind ? { kind } : {}), ...(status ? { status } : {}), ...(tag ? { tag } : {}), ...o }); for (const [k, v] of [...p]) if (!v) p.delete(k); return `/workspace/${slug}/contacts${p.size ? `?${p}` : ""}`; };
  const chip = (on: boolean) => `px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${on ? "bg-emerald-600 text-white" : "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300"}`;
  return (
    <OrgShell org={m.org} role={m.role} tab="contacts">
      {error ? <p className="text-sm text-gray-600">Contacts are being switched on. Please check back soon.</p> : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <form action={`/workspace/${slug}/contacts`} className="flex-1 min-w-[220px] relative" role="search">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" aria-hidden="true" />
              <input name="q" defaultValue={q} placeholder="Search name, company, email or city" aria-label="Search contacts" className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 pl-9 pr-3 py-2 text-sm" />
              {kind && <input type="hidden" name="kind" value={kind} />}{status && <input type="hidden" name="status" value={status} />}
            </form>
            {can(m.role, "manage_team") && <a href={`/api/orgs/${m.org.id}/contacts/export`} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold border border-gray-300 dark:border-gray-700"><Download className="w-4 h-4" aria-hidden="true" />CSV</a>}
          </div>
          <nav aria-label="Stage" className="flex gap-2 overflow-x-auto"><Link href={href({ status: "" })} className={chip(!status)}>All stages</Link>{CONTACT_STATUS.map((s) => <Link key={s.id} href={href({ status: status === s.id ? "" : s.id })} className={chip(status === s.id)}>{s.label}</Link>)}</nav>
          <nav aria-label="Type" className="flex gap-2 overflow-x-auto"><Link href={href({ kind: "" })} className={chip(!kind)}>All types</Link>{CONTACT_KINDS.map((s) => <Link key={s.id} href={href({ kind: kind === s.id ? "" : s.id })} className={chip(kind === s.id)}>{s.label}</Link>)}</nav>
          {tag && <p className="text-sm">Tag: <b>{tag}</b> <Link href={href({ tag: "" })} className="underline text-emerald-700">clear</Link></p>}
          {editable && <ContactForm orgId={m.org.id} slug={slug} team={team} />}
          {(rows ?? []).length === 0 ? (
            <p className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-8 text-center text-sm text-gray-600">{q || kind || status || tag ? "No contacts match." : "No contacts yet. Add the venues, promoters, artists and press you work with, and the whole team can see them."}</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-gray-500 border-b border-gray-100 dark:border-gray-800"><th className="p-3 font-semibold">Name</th><th className="p-3 font-semibold">Type</th><th className="p-3 font-semibold">Stage</th><th className="p-3 font-semibold">Looked after by</th><th className="p-3 font-semibold">Last contact</th></tr></thead>
                <tbody>{(rows ?? []).map((c) => { const st = CONTACT_STATUS.find((s) => s.id === c.status); return (
                  <tr key={c.id} className="border-b border-gray-50 dark:border-gray-800/60 align-top">
                    <td className="p-3"><Link href={`/workspace/${slug}/contacts/${c.id}`} className="font-bold text-gray-900 dark:text-white hover:text-emerald-700">{c.name}</Link><span className="block text-xs text-gray-500">{[c.company, c.city].filter(Boolean).join(" · ")}</span>{(c.tags as string[]).length > 0 && <span className="mt-1 flex flex-wrap gap-1">{(c.tags as string[]).map((t) => <Link key={t} href={href({ tag: t })} className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-zinc-800 text-[11px]">{t}</Link>)}</span>}</td>
                    <td className="p-3">{label(CONTACT_KINDS, c.kind)}</td>
                    <td className="p-3"><span className={`px-2 py-0.5 rounded-full text-xs font-bold ${TONE[st?.tone ?? "gray"]}`}>{st?.label}</span></td>
                    <td className="p-3">{c.owner_id ? names.get(c.owner_id) ?? "Former member" : "–"}</td>
                    <td className="p-3 text-gray-600 whitespace-nowrap">{c.last_contacted_at ? new Date(c.last_contacted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Never"}</td>
                  </tr>
                ); })}</tbody>
              </table>
            </div>
          )}
        </>
      )}
    </OrgShell>
  );
}
