"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { DEFAULT_FX, detectSource, guessMapping, parseCsv, readStatement, SOURCES, type Mapping, type SourceId } from "@/lib/royalties/parse";

const field = "w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const primary = "px-4 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50";
const MAX = 5 * 1024 * 1024;
const FIELDS: { key: keyof Mapping; label: string; required?: boolean }[] = [
  { key: "title", label: "Track or song title", required: true },
  { key: "amount", label: "Amount earned", required: true },
  { key: "period", label: "Month or period" },
  { key: "store", label: "Store or service" },
  { key: "isrc", label: "ISRC" },
  { key: "quantity", label: "Streams or units" },
  { key: "currency", label: "Currency" },
];

/** Pick a CSV, check the preview (source, columns, rate, total), then import. */
export default function ImportStatement({ canImport, limitNote }: { canImport: boolean; limitNote: string | null }) {
  const router = useRouter();
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [source, setSource] = useState<SourceId>("other");
  const [mapping, setMapping] = useState<Partial<Mapping>>({});
  const [headers, setHeaders] = useState<string[]>([]);
  const [fx, setFx] = useState<Record<string, number>>({});
  const [fallback, setFallback] = useState("");
  const [showCols, setShowCols] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = async (f: File | undefined) => {
    setMsg(null);
    if (!f) return;
    if (f.size > MAX) return setMsg({ ok: false, text: "That file is too big (5 MB max). Export one year or less at a time." });
    const text = await f.text();
    try {
      // Only read the column names here: if we can't guess a column, the
      // member picks it below instead of the file being rejected.
      const rows = parseCsv(text);
      if (rows.length < 2) throw new Error("This file has no rows. Please export your statement as a CSV file.");
      setFile({ name: f.name, text });
      setHeaders(rows[0]);
      setSource(detectSource(rows[0]));
      const g = guessMapping(rows[0]);
      setMapping(g);
      setShowCols(!g.title || !g.amount);
      setFx({});
      setFallback("");
    } catch (e) {
      setFile(null);
      setMsg({ ok: false, text: e instanceof Error ? e.message : "We couldn't read that file." });
    }
  };

  let preview: ReturnType<typeof readStatement> | null = null;
  let previewError = "";
  if (file) {
    try {
      preview = readStatement(file.text, { source, mapping: mapping as Mapping, fx, fallbackPeriod: fallback ? `${fallback}-01` : undefined });
    } catch (e) {
      previewError = e instanceof Error ? e.message : "Check the columns below.";
    }
  }
  const currencies = preview ? [...new Set([...preview.currencies, ...preview.missingRates])].filter((c) => c !== "GBP") : [];

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/royalties/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ filename: file.name, source, csv: file.text, mapping, fx, fallbackPeriod: fallback ? `${fallback}-01` : undefined }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setMsg({ ok: false, text: d?.error || "Import failed. Please try again." });
    setMsg({ ok: true, text: `Imported ${d.lines.toLocaleString("en-GB")} lines${d.skipped ? ` (${d.skipped} rows without an amount or title were skipped)` : ""}.` });
    setFile(null);
    router.refresh();
  };

  if (!canImport)
    return (
      <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-4 text-sm text-gray-800 dark:text-gray-200">
        {limitNote} <Link href="/pro" className="font-bold text-emerald-700 dark:text-emerald-400 underline">See GRID Pro</Link>
      </div>
    );

  return (
    <div className="space-y-4">
      <label className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border-2 border-dashed border-gray-300 dark:border-zinc-700 p-4 cursor-pointer hover:border-emerald-500">
        <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center flex-none" aria-hidden="true"><Upload className="w-5 h-5" /></span>
        <span className="text-sm text-gray-700 dark:text-gray-300 flex-1"><b className="text-gray-900 dark:text-white">{file ? file.name : "Choose a statement (CSV)"}</b><span className="block text-xs text-gray-500">From DistroKid, TuneCore, CD Baby, Amuse, PRS, PPL or any CSV with a title and an amount. Max 5 MB.</span></span>
        <input type="file" accept=".csv,text/csv,.txt" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} aria-label="Choose a statement file" />
      </label>

      {file && (
        <div className="space-y-4 rounded-xl border border-gray-200 dark:border-zinc-800 p-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Where is it from?
              <select value={source} onChange={(e) => setSource(e.target.value as SourceId)} className={`mt-1 ${field}`}>
                {Object.entries(SOURCES).map(([id, s]) => <option key={id} value={id}>{s.name}</option>)}
              </select>
            </label>
            {!mapping.period && (
              <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Which month is it for?
                <input type="month" value={fallback} onChange={(e) => setFallback(e.target.value)} className={`mt-1 ${field}`} />
              </label>
            )}
          </div>
          <details open={showCols || !!previewError} onToggle={(e) => setShowCols(e.currentTarget.open)}>
            <summary className="cursor-pointer text-sm font-semibold text-gray-700 dark:text-gray-300">Columns we found {preview ? "✓" : ""}</summary>
            <div className="mt-2 grid sm:grid-cols-2 gap-2">
              {FIELDS.map((f) => (
                <label key={f.key} className="block text-xs font-semibold text-gray-600 dark:text-gray-400">{f.label}{f.required ? " *" : ""}
                  <select value={mapping[f.key] ?? ""} onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value || undefined }))} className={`mt-1 ${field}`}>
                    <option value="">{f.required ? "Choose a column" : "Not in this file"}</option>
                    {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </details>
          {currencies.length > 0 && (
            <div className="grid sm:grid-cols-3 gap-2">
              {currencies.map((c) => (
                <label key={c} className="block text-xs font-semibold text-gray-600 dark:text-gray-400">1 {c} = £
                  <input type="number" step="0.0001" min="0.0001" max="9.9999" value={fx[c] ?? DEFAULT_FX[c] ?? ""} onChange={(e) => setFx((x) => ({ ...x, [c]: Number(e.target.value) }))} className={`mt-1 ${field}`} />
                </label>
              ))}
              <p className="sm:col-span-3 text-[11px] text-gray-500">Approximate rate. Use the rate on your statement or the day you were paid if you know it.</p>
            </div>
          )}
          {previewError ? (
            <p className="text-sm text-red-600" role="alert">{previewError}</p>
          ) : preview && (
            <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3 text-sm text-gray-800 dark:text-gray-200" role="status">
              <b>{preview.lines.length.toLocaleString("en-GB")}</b> lines{preview.period_start ? <> from <b>{new Date(preview.period_start).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</b> to <b>{new Date(preview.period_end!).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</b></> : null}, totalling <b>£{preview.total_gbp.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>.
              {preview.skipped > 0 && <span className="block text-xs text-gray-500">{preview.skipped} rows will be skipped (no amount, title or month{preview.missingRates.length ? `, or no rate for ${preview.missingRates.join(", ")}` : ""}).</span>}
              {preview.truncated && <span className="block text-xs text-amber-700">Only the first 50,000 rows will be imported. Split big files by year.</span>}
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={submit} disabled={busy || !preview || !preview.lines.length} className={primary}>{busy ? "Importing…" : "Import statement"}</button>
            <button type="button" onClick={() => setFile(null)} className="px-4 py-2 rounded-xl text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300">Cancel</button>
          </div>
        </div>
      )}
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
    </div>
  );
}
