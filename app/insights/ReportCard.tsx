"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";

type Report = { headline: string; highlights: string[]; next_steps: string[] };

/** AI report (Pro) plus Download PDF (print) and CSV. */
export default function ReportCard({ days, initial, initialDate, canAi }: { days: number; initial: Report | null; initialDate: string | null; canAi: boolean }) {
  const [report, setReport] = useState(initial);
  const [date, setDate] = useState(initialDate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const write = async () => {
    setBusy(true);
    setError("");
    const res = await fetch("/api/insights/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ days }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(d?.error || "Couldn't write a report. Please try again.");
    setReport(d.report);
    setDate(new Date().toISOString());
  };
  const btn = "px-3.5 py-2 rounded-xl text-sm font-bold";
  return (
    <section className="rounded-2xl bg-zinc-900 text-white p-5 print:bg-white print:text-black print:border print:border-gray-300" aria-label="AI report">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-300 print:text-emerald-800 inline-flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> AI report{date ? ` · ${new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : ""}</p>
        <div className="flex flex-wrap gap-2 print:hidden">
          {canAi && <button type="button" onClick={write} disabled={busy} className={`${btn} bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50`}>{busy ? "Writing…" : report ? "Write a new report" : "Write my report"}</button>}
          <button type="button" onClick={() => window.print()} className={`${btn} border border-zinc-600 hover:border-emerald-400`}>Download PDF</button>
          <a href={`/api/insights/export?days=${days}`} className={`${btn} border border-zinc-600 hover:border-emerald-400`}>Export CSV</a>
        </div>
      </div>
      {report ? (
        <div className="mt-3 space-y-3">
          <p className="text-lg font-bold">{report.headline}</p>
          <ul className="space-y-1 text-sm text-zinc-200 print:text-gray-800 list-disc pl-5">{report.highlights.map((x, i) => <li key={i}>{x}</li>)}</ul>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-300 print:text-emerald-800">Next steps</p>
            <ol className="mt-1 space-y-1 text-sm text-zinc-200 print:text-gray-800 list-decimal pl-5">{report.next_steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
          </div>
        </div>
      ) : canAi ? (
        <p className="mt-3 text-sm text-zinc-300">Get a plain-English summary of what changed and what to do next, written from your numbers.</p>
      ) : (
        <p className="mt-3 text-sm text-zinc-300">With <Link href="/pro" className="font-bold text-emerald-300 underline">GRID Pro</Link>, AI writes you a report on what changed and what to do next, from your real numbers.</p>
      )}
      {error && <p className="mt-2 text-sm text-red-300" role="alert">{error}</p>}
      <p className="mt-3 text-[11px] text-zinc-400 print:text-gray-500">{report ? "Written by AI from the numbers on this page. Check anything important." : ""}</p>
    </section>
  );
}
