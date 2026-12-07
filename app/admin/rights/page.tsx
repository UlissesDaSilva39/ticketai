import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { evidenceLabel, showIsrc, showIswc, totalPct, type AssetKind } from "@/lib/rights/core";
import RightsDecision from "./RightsDecision";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rights | GRID admin" };

const TABS = [{ id: "pending", label: "Waiting to be checked" }, { id: "disputed", label: "Disputed" }, { id: "verified", label: "Verified" }] as const;
type Rec = { id: string; kind: AssetKind; title: string; code: string | null; owner_id: string; status: string; disputed: boolean; conflict_with: string | null; updated_at: string };

// /admin is admins-only (proxy.ts).
export default async function AdminRightsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const want = (await searchParams).tab;
  const tab = TABS.find((t) => t.id === want)?.id ?? "pending";
  const admin = createAdminClient();
  const pick = (q: ReturnType<ReturnType<typeof admin.from>["select"]>) => (tab === "disputed" ? q.eq("disputed", true) : q.eq("status", tab).eq("disputed", false));
  const [w, r] = await Promise.all([
    pick(admin.from("rights_works").select("id, title, iswc, owner_id, status, disputed, conflict_with, updated_at")).order("updated_at", { ascending: true }).limit(200),
    pick(admin.from("rights_recordings").select("id, title, isrc, owner_id, status, disputed, conflict_with, updated_at")).order("updated_at", { ascending: true }).limit(200),
  ]);
  const recs: Rec[] = [
    ...((w.data ?? []) as Record<string, string>[]).map((x) => ({ ...x, kind: "work" as const, code: x.iswc ? showIswc(x.iswc) : null })),
    ...((r.data ?? []) as Record<string, string>[]).map((x) => ({ ...x, kind: "recording" as const, code: x.isrc ? showIsrc(x.isrc) : null })),
  ] as unknown as Rec[];
  const ids = recs.map((x) => x.id);
  const [{ data: shares }, { data: evidence }] = ids.length ? await Promise.all([
    admin.from("rights_shares").select("asset_id, party_name, role, share_pct").in("asset_id", ids),
    admin.from("rights_evidence").select("id, asset_id, kind, description").in("asset_id", ids),
  ]) : [{ data: [] }, { data: [] }];
  const owners = [...new Set(recs.map((x) => x.owner_id))];
  const { data: people } = owners.length ? await admin.from("profiles").select("id, full_name, username").in("id", owners) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id as string, (p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) as string]));

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/admin" className="text-sm text-gray-500 hover:underline">← Admin</Link>
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-2">Rights</h1>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Check the evidence before verifying. The database refuses to verify without evidence, without splits adding up to 100%, or while disputed. Disputes appear when two members register the same ISWC or ISRC; upholding one rejects the other.</p>
      <nav className="mt-4 flex gap-2" aria-label="Status">
        {TABS.map((t) => <Link key={t.id} href={`/admin/rights?tab=${t.id}`} aria-current={t.id === tab ? "page" : undefined} className={`px-4 py-1.5 rounded-full text-sm font-semibold ${t.id === tab ? "bg-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800"}`}>{t.label}</Link>)}
      </nav>
      {w.error ? <p className="mt-6 text-sm text-gray-600">Rights aren&apos;t switched on yet: run the 20261221000000_rights.sql migration.</p> : recs.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 text-center text-gray-600">Nothing here.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {recs.map((x) => {
            const sh = (shares ?? []).filter((s) => s.asset_id === x.id);
            const ev = (evidence ?? []).filter((e) => e.asset_id === x.id);
            return (
              <li key={x.id} className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase text-emerald-700">{x.kind === "work" ? "Song" : "Recording"}</span>
                  <Link href={`/rights/${x.kind}/${x.id}`} className="font-bold text-gray-900 dark:text-white hover:underline">{x.title}</Link>
                  {x.code && <span className="text-xs font-mono text-gray-600">{x.code}</span>}
                  <span className="text-sm text-gray-600">by {who.get(x.owner_id) ?? "member"}</span>
                  {x.disputed && x.conflict_with && <Link href={`/rights/${x.kind}/${x.conflict_with}`} className="text-xs font-bold text-red-700 underline">Compare with the other claim</Link>}
                </div>
                <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">{sh.map((s) => `${s.party_name} ${Number(s.share_pct)}%`).join(" · ") || "No splits"} <span className={totalPct(sh) === 100 ? "text-emerald-700" : "text-amber-700"}>(total {totalPct(sh)}%)</span></p>
                <p className="mt-1 text-xs text-gray-600">Evidence: {ev.length ? ev.map((e, i) => <span key={e.id}>{i ? ", " : ""}<a href={`/api/rights/evidence/${e.id}`} target="_blank" rel="noopener noreferrer" className="underline">{evidenceLabel(e.kind)}{e.description ? ` (${e.description})` : ""}</a></span>) : "none"}</p>
                {tab !== "verified" && <RightsDecision kind={x.kind} id={x.id} mode={tab === "disputed" ? "disputed" : "pending"} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
