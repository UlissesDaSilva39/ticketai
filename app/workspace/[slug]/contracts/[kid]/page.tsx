import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { UUID } from "@/lib/orgs/calendar";
import { CONTRACT_STATUS, lineDiff } from "@/lib/orgs/contracts";
import { activeTeam } from "@/lib/orgs/people";
import { currentUser, orgFor } from "@/lib/orgs/server";
import { ContractEditor, ContractStatus, DeleteContract } from "@/components/business/ContractClient";
import OrgShell from "../../OrgShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contract | GRID Business" };

type V = { version: number; body: string; note: string | null; author_id: string | null; created_at: string };
const TONE: Record<string, string> = { gray: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300", blue: "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200", emerald: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", red: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200" };
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function ContractPage({ params, searchParams }: { params: Promise<{ slug: string; kid: string }>; searchParams: Promise<{ v?: string; from?: string; to?: string }> }) {
  const { slug, kid } = await params;
  const sp = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/workspace/${slug}/contracts/${kid}`);
  const m = await orgFor(slug, user.id);
  if (!m || !UUID.test(kid)) notFound();
  const admin = createAdminClient();
  const { data: k } = await admin.from("org_contracts").select("*").eq("id", kid).eq("org_id", m.org.id).maybeSingle();
  if (!k) notFound();
  const [{ data: vs }, team, { data: ct }, { data: bk }] = await Promise.all([
    admin.from("org_contract_versions").select("version, body, note, author_id, created_at").eq("contract_id", kid).order("version", { ascending: false }).limit(500),
    activeTeam(m.org.id),
    k.contact_id ? admin.from("org_contacts").select("id, name").eq("id", k.contact_id).maybeSingle() : Promise.resolve({ data: null }),
    k.booking_id ? admin.from("org_bookings").select("id, title").eq("id", k.booking_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const versions = (vs ?? []) as V[];
  const names = new Map(team.map((p) => [p.id, p.name]));
  const byNo = new Map(versions.map((v) => [v.version, v]));
  const current = byNo.get(k.current_version);
  const st = CONTRACT_STATUS.find((s) => s.id === k.status) ?? CONTRACT_STATUS[0];
  const locked = k.status === "signed" || k.status === "cancelled";
  const editable = can(m.role, "edit") && !locked;
  const isAdmin = can(m.role, "manage_team");
  // Compare: ?from=1&to=3 ; Read an older version: ?v=2
  const a = byNo.get(Number(sp.from)), b = byNo.get(Number(sp.to));
  const diff = a && b ? lineDiff(a.body, b.body) : null;
  const viewing = !diff ? byNo.get(Number(sp.v)) : undefined;
  const base = `/workspace/${slug}/contracts/${kid}`;
  const tags = (n: number) => [n === k.current_version && "current", n === k.sent_version && "sent", n === k.signed_version && "signed"].filter(Boolean) as string[];
  return (
    <OrgShell org={m.org} role={m.role} tab="contracts">
      <Link href={`/workspace/${slug}/contracts`} className="text-sm text-gray-500 hover:underline">&larr; Contracts</Link>
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 space-y-2">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-bold text-gray-900 dark:text-white">{k.title}</h2><span className={`text-xs font-bold px-2 py-1 rounded-full ${TONE[st.tone]}`}>{st.label}</span></div>
        <p className="text-sm text-gray-600 dark:text-gray-400 flex flex-wrap gap-x-3">
          {ct && <span>With <Link href={`/workspace/${slug}/contacts/${ct.id}`} className="font-semibold text-emerald-700 hover:underline">{ct.name}</Link></span>}
          {bk && <span>For <Link href={`/workspace/${slug}/calendar/${bk.id}`} className="font-semibold text-emerald-700 hover:underline">{bk.title}</Link></span>}
          {k.sent_version && <span>Version {k.sent_version} sent</span>}
          {k.signed_version && <span className="font-semibold text-emerald-700">Version {k.signed_version} signed {k.signed_at ? when(k.signed_at) : ""}</span>}
        </p>
        {editable && k.current_version > 0 && <ContractStatus orgId={m.org.id} id={kid} version={k.current_version} canSign={isAdmin} sent={k.status === "sent" && k.sent_version === k.current_version} />}
        {locked && <p className="text-sm text-gray-600 dark:text-gray-400">This contract is {k.status}, so it&apos;s locked. All versions stay on record below.</p>}
      </div>

      <div className="grid lg:grid-cols-[1fr_280px] gap-4 items-start">
        <section aria-labelledby="text" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
          {diff ? (
            <>
              <div className="flex items-center justify-between gap-2 mb-2"><h2 id="text" className="font-bold text-gray-900 dark:text-white">What changed from version {a!.version} to {b!.version}</h2><Link href={base} className="text-sm font-semibold text-emerald-700 hover:underline">Close</Link></div>
              <p className="text-xs text-gray-500 mb-2"><span className="bg-emerald-100 dark:bg-emerald-900/50 px-1">Green</span> was added, <span className="bg-red-100 dark:bg-red-900/50 line-through px-1">red</span> was removed.</p>
              <pre className="whitespace-pre-wrap font-mono text-[13px] leading-relaxed rounded-lg border border-gray-200 dark:border-gray-800 p-3 overflow-x-auto">
                {diff.every((l) => l.kind === "same") ? <span className="text-gray-500">No differences.</span> : diff.map((l, i) => <div key={i} className={l.kind === "add" ? "bg-emerald-100 dark:bg-emerald-900/50" : l.kind === "del" ? "bg-red-100 dark:bg-red-900/50 line-through text-red-900 dark:text-red-200" : "text-gray-600 dark:text-gray-400"}><span aria-hidden="true" className="select-none mr-2">{l.kind === "add" ? "+" : l.kind === "del" ? "−" : " "}</span><span className="sr-only">{l.kind === "add" ? "Added: " : l.kind === "del" ? "Removed: " : ""}</span>{l.text || " "}</div>)}
              </pre>
            </>
          ) : viewing && viewing.version !== k.current_version ? (
            <>
              <div className="flex items-center justify-between gap-2 mb-2"><h2 id="text" className="font-bold text-gray-900 dark:text-white">Version {viewing.version} (older)</h2><Link href={base} className="text-sm font-semibold text-emerald-700 hover:underline">Back to the latest</Link></div>
              <pre className="whitespace-pre-wrap font-mono text-[13px] leading-relaxed rounded-lg bg-gray-50 dark:bg-gray-950 p-3">{viewing.body}</pre>
            </>
          ) : editable ? (
            <><h2 id="text" className="sr-only">Edit the contract</h2><ContractEditor key={k.current_version} orgId={m.org.id} id={kid} body={current?.body ?? ""} version={k.current_version} wasSent={k.status === "sent"} /></>
          ) : (
            <><h2 id="text" className="font-bold text-gray-900 dark:text-white mb-2">Version {k.current_version}</h2>{current ? <pre className="whitespace-pre-wrap font-mono text-[13px] leading-relaxed rounded-lg bg-gray-50 dark:bg-gray-950 p-3">{current.body}</pre> : <p className="text-sm text-gray-500">Nothing written yet.</p>}</>
          )}
        </section>

        <aside aria-labelledby="hist" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
          <h2 id="hist" className="font-bold text-gray-900 dark:text-white mb-2">Version history</h2>
          {versions.length === 0 ? <p className="text-sm text-gray-500">No versions yet.</p> : (
            <ol className="space-y-3">{versions.map((v) => (
              <li key={v.version} className="text-sm">
                <p className="font-semibold text-gray-900 dark:text-white">Version {v.version} {tags(v.version).map((t) => <span key={t} className="ml-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">{t}</span>)}</p>
                <p className="text-xs text-gray-500">{when(v.created_at)}{v.author_id && names.get(v.author_id) ? ` · ${names.get(v.author_id)}` : ""}</p>
                {v.note && <p className="text-xs text-gray-700 dark:text-gray-300 italic">“{v.note}”</p>}
                <p className="text-xs flex gap-3 mt-0.5">
                  {v.version !== k.current_version && <Link href={`${base}?v=${v.version}`} className="font-semibold text-emerald-700 hover:underline">Read</Link>}
                  {v.version > 1 && byNo.has(v.version - 1) && <Link href={`${base}?from=${v.version - 1}&to=${v.version}`} className="font-semibold text-emerald-700 hover:underline">What changed</Link>}
                  {v.version !== k.current_version && <Link href={`${base}?from=${v.version}&to=${k.current_version}`} className="font-semibold text-emerald-700 hover:underline">Compare with latest</Link>}
                </p>
              </li>
            ))}</ol>
          )}
          {isAdmin && k.status === "draft" && !k.sent_version && !k.signed_version && <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800"><DeleteContract orgId={m.org.id} slug={slug} id={kid} /></div>}
        </aside>
      </div>
    </OrgShell>
  );
}
