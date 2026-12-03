import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Users } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { kindLabel, roleLabel } from "@/lib/orgs/core";
import { currentUser } from "@/lib/orgs/server";
import { CreateOrgForm, InviteAnswer } from "@/components/business/OrgClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "GRID Business | GRID" };

export default async function WorkspaceHome() {
  const user = await currentUser();
  if (!user) redirect("/login?redirect=/workspace");
  const admin = createAdminClient();
  const { data: mine, error } = await admin.from("org_members").select("org_id, role, status, invited_by").eq("user_id", user.id).limit(100);
  const ids = (mine ?? []).map((m) => m.org_id as string);
  const [{ data: orgs }, { data: counts }] = ids.length ? await Promise.all([
    admin.from("orgs").select("id, name, slug, kind, city").in("id", ids),
    admin.from("org_members").select("org_id").in("org_id", ids).eq("status", "active"),
  ]) : [{ data: [] }, { data: [] }];
  const byId = new Map((orgs ?? []).map((o) => [o.id as string, o]));
  const size = (id: string) => (counts ?? []).filter((c) => c.org_id === id).length;
  const active = (mine ?? []).filter((m) => m.status === "active" && byId.has(m.org_id));
  const invites = (mine ?? []).filter((m) => m.status === "invited" && byId.has(m.org_id));
  const card = "rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900";
  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-6 py-6 grid grid-cols-12 gap-6">
        <nav aria-label="Your library" className="col-span-12 lg:col-span-3 hidden lg:block"><Sidebar /></nav>
        <main className="col-span-12 lg:col-span-9 space-y-4">
          <div>
            <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: "var(--font-antonio)" }}>GRID Business</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400 max-w-2xl">Run your label, venue, promotions, management or studio with your team: everyone has the right access, and every team change is recorded.</p>
          </div>
          {error ? <p className={`${card} p-6 text-sm text-gray-600`}>GRID Business is being switched on. Please check back soon.</p> : (
            <>
              {invites.length > 0 && (
                <section className={`${card} p-4 border-emerald-300`} aria-labelledby="inv-h">
                  <h2 id="inv-h" className="font-bold text-gray-900 dark:text-white">Invitations</h2>
                  <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-800">{invites.map((m) => { const o = byId.get(m.org_id)!; return (
                    <li key={m.org_id} className="py-3 flex flex-wrap items-center gap-3"><div className="flex-1"><p className="font-semibold">{o.name}</p><p className="text-xs text-gray-500">{kindLabel(o.kind as string)} · join as {roleLabel(m.role as string)}</p></div><InviteAnswer orgId={o.id as string} /></li>
                  ); })}</ul>
                </section>
              )}
              <section aria-labelledby="orgs-h">
                <h2 id="orgs-h" className="sr-only">Your organisations</h2>
                {active.length === 0 ? <p className={`${card} p-6 text-sm text-gray-600 dark:text-gray-400`}>You&apos;re not in an organisation yet. Create one below, or ask your team to invite your @username.</p> : (
                  <ul className="grid sm:grid-cols-2 gap-3">{active.map((m) => { const o = byId.get(m.org_id)!; return (
                    <li key={m.org_id}><Link href={`/workspace/${o.slug}`} className={`${card} p-4 flex gap-3 hover:border-emerald-500`}>
                      <span className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 grid place-items-center" aria-hidden="true"><Building2 className="w-6 h-6" /></span>
                      <span className="flex-1 min-w-0"><span className="block font-bold text-gray-900 dark:text-white truncate">{o.name as string}</span><span className="block text-xs text-gray-500">{[kindLabel(o.kind as string), o.city].filter(Boolean).join(" · ")}</span><span className="mt-1 inline-flex items-center gap-1 text-xs text-gray-600"><Users className="w-3.5 h-3.5" aria-hidden="true" />{size(o.id as string)} · you&apos;re {roleLabel(m.role as string)}</span></span>
                    </Link></li>
                  ); })}</ul>
                )}
              </section>
              <section className={`${card} p-4`} aria-labelledby="new-h"><h2 id="new-h" className="font-bold text-gray-900 dark:text-white mb-2">Create an organisation</h2><CreateOrgForm /></section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
