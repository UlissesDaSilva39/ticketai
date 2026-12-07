import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, FileText, History, Link2, Pencil, ShieldCheck } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { evidenceLabel, isKind, roleLabel, showIsrc, showIswc, STATUS, submitBlockers, totalPct } from "@/lib/rights/core";
import { currentUser, describeChange, loadAsset, loadHistory } from "@/lib/rights/server";
import { EvidenceAdder, SubmitButton } from "@/components/rights/RecordActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rights record | GRID" };

export default async function RightsRecordPage({ params, searchParams }: { params: Promise<{ kind: string; id: string }>; searchParams: Promise<{ warning?: string }> }) {
  const { kind, id } = await params;
  const warning = (await searchParams).warning?.slice(0, 200);
  if (!isKind(kind)) notFound();
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/rights/${kind}/${id}`);
  const d = await loadAsset(kind, id, user.id);
  if (!d) notFound();
  const a = d.asset;
  const history = await loadHistory(kind, id);
  const st = STATUS[a.status] ?? STATUS.draft;
  const total = totalPct(d.shares);
  const blockers = submitBlockers(a, d.shares, d.evidence.length);
  const editable = d.owner && ["draft", "rejected"].includes(a.status);
  const memberIds = d.shares.map((s) => s.member_id).filter(Boolean);
  const { data: people } = memberIds.length ? await createAdminClient().from("profiles").select("id, username").in("id", memberIds) : { data: [] };
  const uname = new Map((people ?? []).map((p) => [p.id as string, p.username as string]));
  const card = "rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5";
  const tone = { gray: "bg-gray-100 text-gray-800 dark:bg-zinc-800 dark:text-gray-200", amber: "bg-amber-50 text-amber-900 border-amber-200", emerald: "bg-emerald-50 text-emerald-900 border-emerald-200", red: "bg-red-50 text-red-900 border-red-200" }[st.tone];
  const details = kind === "work"
    ? [["ISWC", a.iswc ? showIswc(a.iswc) : "Not added"], ["Other titles", a.alt_titles]]
    : [["ISRC", a.isrc ? showIsrc(a.isrc) : "Not added"], ["Artist", a.artist_name], ["Label", a.label], ["Released", a.release_date]];

  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-4xl px-6 py-8 space-y-4">
        <Link href={d.admin && !d.owner ? "/admin/rights" : "/rights"} className="text-sm text-gray-500 hover:underline">&larr; {d.admin && !d.owner ? "Admin: Rights" : "Rights"}</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">{kind === "work" ? "Song (work)" : "Recording (master)"}</p>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{a.title}</h1>
          </div>
          {editable && <Link href={`/rights/${kind}/${id}/edit`} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold border border-gray-300 dark:border-gray-700"><Pencil className="w-4 h-4" aria-hidden="true" />Edit</Link>}
        </div>
        {warning && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 p-3 text-sm">Saved as a draft, but: {warning} Use Edit to fix it.</p>}
        <div className={`rounded-xl border p-3 text-sm flex items-start gap-2 ${tone}`}>
          {a.status === "verified" ? <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" /> : null}
          <div><p className="font-bold">{st.label}</p>{a.decision_note && <p>GRID&apos;s note: {a.decision_note}</p>}{a.status === "verified" && <p className="text-xs mt-0.5">GRID checked the evidence and splits. Verified records can only be changed by contacting GRID.</p>}</div>
        </div>
        {a.disputed && <p className="rounded-xl border border-red-200 bg-red-50 text-red-900 p-3 text-sm flex gap-2"><AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />Another member has registered the same {kind === "work" ? "ISWC" : "ISRC"}. Both records are kept apart and neither can be verified until GRID reviews the evidence. Add your strongest evidence below.</p>}

        <section className={card} aria-labelledby="d-h">
          <h2 id="d-h" className="font-bold">Details</h2>
          <dl className="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">{details.filter((x) => x[1]).map(([k, v]) => <div key={k as string} className="flex gap-2"><dt className="text-gray-500 w-28 shrink-0">{k}</dt><dd className="font-medium font-mono">{v}</dd></div>)}</dl>
        </section>

        <section className={card} aria-labelledby="s-h">
          <div className="flex items-center justify-between"><h2 id="s-h" className="font-bold">{kind === "work" ? "Songwriting splits" : "Master ownership"}</h2><span className={`text-sm font-bold tabular-nums ${total === 100 ? "text-emerald-700" : "text-amber-700"}`}>Total {total}%</span></div>
          {d.shares.length === 0 ? <p className="text-sm text-gray-500 mt-2">No splits yet.</p> : (
            <table className="mt-2 w-full text-sm"><thead><tr className="text-left text-gray-500 border-b border-gray-100 dark:border-gray-800"><th className="py-2 font-semibold">Who</th><th className="py-2 font-semibold">Role</th>{kind === "work" && <th className="py-2 font-semibold">Society / IPI</th>}<th className="py-2 font-semibold text-right">Share</th></tr></thead>
              <tbody>{d.shares.map((s) => (
                <tr key={s.id} className="border-b border-gray-50 dark:border-gray-800/60"><td className="py-2">{s.party_name}{s.member_id && uname.get(s.member_id) && <Link href={`/u/${uname.get(s.member_id)}`} className="ml-1 text-xs text-emerald-700 hover:underline">@{uname.get(s.member_id)}</Link>}</td><td className="py-2">{roleLabel(s.role)}</td>{kind === "work" && <td className="py-2 text-xs text-gray-600">{[s.pro, s.ipi].filter(Boolean).join(" · ") || "–"}</td>}<td className="py-2 text-right font-bold tabular-nums">{Number(s.share_pct)}%</td></tr>
              ))}</tbody></table>
          )}
        </section>

        <section className={card} aria-labelledby="e-h">
          <h2 id="e-h" className="font-bold">Evidence</h2>
          <p className="text-xs text-gray-500">What proves these splits: a signed split sheet, a contract, a PRS/PPL registration, session files or a distributor record.</p>
          {d.evidence.length === 0 ? <p className="text-sm text-gray-500 mt-2">No evidence yet.</p> : (
            <ul className="mt-2 space-y-1.5">{d.evidence.map((e) => (
              <li key={e.id} className="flex items-center gap-2 text-sm">{e.url ? <Link2 className="w-4 h-4 text-emerald-600" aria-hidden="true" /> : <FileText className="w-4 h-4 text-emerald-600" aria-hidden="true" />}
                <a href={`/api/rights/evidence/${e.id}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">{evidenceLabel(e.kind)}</a>
                {e.description && <span className="text-gray-600 dark:text-gray-400">· {e.description}</span>}
                <span className="ml-auto text-xs text-gray-500">{new Date(e.created_at).toLocaleDateString("en-GB")}</span></li>
            ))}</ul>
          )}
          {(d.owner || d.listed) && a.status !== "verified" && <EvidenceAdder kind={kind} id={id} />}
        </section>

        {d.owner && ["draft", "rejected"].includes(a.status) && (
          <section className={card} aria-labelledby="v-h"><h2 id="v-h" className="font-bold mb-2">Get it verified</h2><SubmitButton kind={kind} id={id} blockers={blockers} /></section>
        )}

        <section className={card} aria-labelledby="h-h">
          <h2 id="h-h" className="font-bold flex items-center gap-2"><History className="w-5 h-5 text-emerald-600" aria-hidden="true" />History</h2>
          <p className="text-xs text-gray-500">Every change, permanently. It can&apos;t be edited.</p>
          <ol className="mt-2 space-y-1.5 text-sm">{history.map((h) => (
            <li key={h.id} className="flex gap-3"><span className="text-xs text-gray-500 w-36 shrink-0 tabular-nums">{new Date(h.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span><span><b>{h.actor}</b>: {describeChange(h)}</span></li>
          ))}</ol>
        </section>
      </div>
    </div>
  );
}
