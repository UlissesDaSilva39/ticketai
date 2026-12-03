import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { UUID } from "@/lib/orgs/calendar";
import { CONTRACT_STATUS, TEMPLATES } from "@/lib/orgs/contracts";
import { currentUser, orgFor } from "@/lib/orgs/server";
import { NewContractForm } from "@/components/business/ContractClient";
import OrgShell from "../OrgShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contracts | GRID Business" };

const TONE: Record<string, string> = { gray: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300", blue: "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200", emerald: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", red: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200" };

export default async function ContractsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ booking?: string; contact?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/workspace/${slug}/contracts`);
  const m = await orgFor(slug, user.id);
  if (!m) notFound();
  const admin = createAdminClient();
  const [{ data: rows, error }, { data: contacts }, { data: bookings }] = await Promise.all([
    admin.from("org_contracts").select("id, title, status, current_version, contact_id, booking_id, updated_at").eq("org_id", m.org.id).order("updated_at", { ascending: false }).limit(500),
    admin.from("org_contacts").select("id, name").eq("org_id", m.org.id).order("name").limit(1000),
    admin.from("org_bookings").select("id, title, starts_at, contact_id").eq("org_id", m.org.id).neq("status", "cancelled").order("starts_at", { ascending: false }).limit(300),
  ]);
  const cmap = new Map((contacts ?? []).map((c) => [c.id as string, c.name as string]));
  const bookingOpts = (bookings ?? []).map((b) => ({ id: b.id as string, name: `${b.title} (${new Date(b.starts_at).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric" })})` }));
  const pre = sp.booking && UUID.test(sp.booking) ? (bookings ?? []).find((b) => b.id === sp.booking) : undefined;
  const editable = can(m.role, "edit");
  return (
    <OrgShell org={m.org} role={m.role} tab="contracts">
      {error ? <p className="text-sm text-gray-600">Contracts are being switched on. Please check back soon.</p> : (
        <>
          {editable && <NewContractForm orgId={m.org.id} slug={slug} contacts={[...cmap].map(([id, name]) => ({ id, name }))} bookings={bookingOpts} templates={TEMPLATES.map((t) => ({ id: t.id, name: t.label }))}
            initial={pre ? { booking_id: pre.id, contact_id: pre.contact_id ?? (sp.contact && UUID.test(sp.contact) ? sp.contact : undefined), title: pre.title } : sp.contact && UUID.test(sp.contact) ? { contact_id: sp.contact } : undefined} open={!!pre || !!sp.contact} />}
          {(rows ?? []).length === 0 ? <p className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 p-6 text-center text-sm text-gray-500">No contracts yet. Start one from a template, or from a booking on the calendar.</p> : (
            <ul className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 divide-y divide-gray-100 dark:divide-gray-800">
              {(rows ?? []).map((k) => {
                const st = CONTRACT_STATUS.find((s) => s.id === k.status) ?? CONTRACT_STATUS[0];
                return (
                  <li key={k.id}><Link href={`/workspace/${slug}/contracts/${k.id}`} className="flex items-center gap-3 p-4 hover:bg-gray-50 dark:hover:bg-gray-800">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 dark:text-white truncate">{k.title}</p>
                      <p className="text-xs text-gray-500">{[k.contact_id ? cmap.get(k.contact_id) : null, `version ${k.current_version}`, `updated ${new Date(k.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`].filter(Boolean).join(" · ")}</p>
                    </div>
                    <span className={`text-xs font-bold px-2 py-1 rounded-full ${TONE[st.tone]}`}>{st.label}</span>
                  </Link></li>
                );
              })}
            </ul>
          )}
          <p className="text-xs text-gray-500">Every save is kept as a numbered version, so you can always see what changed. Signed contracts are locked.</p>
        </>
      )}
    </OrgShell>
  );
}
