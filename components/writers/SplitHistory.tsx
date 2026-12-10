"use client";
import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

type Version = {
  version: number;
  status: string;
  createdAt: string;
  lockedAt: string | null;
  by: string | null;
  note: string | null;
  changes: string[];
  shares: { id: string; name: string; role: string; pct: number }[];
  signatures: { id: string; name: string; typedName: string; at: string }[];
};

const stamp = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const short = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Every version of the split sheet: what changed, who made it and when, and who signed it (and when). */
export default function SplitHistory({ songId, onClose }: { songId: string; onClose: () => void }) {
  const [rows, setRows] = useState<Version[] | null>(null);
  useEffect(() => {
    fetch(`/api/writers/${songId}/splits/history`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { versions: [] }))
      .then((d) => setRows(d.versions ?? []))
      .catch(() => setRows([]));
  }, [songId]);
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="history-title">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 p-5" data-testid="split-history">
        <div className="flex items-center justify-between">
          <h2 id="history-title" className="text-lg font-bold text-gray-900 dark:text-white">
            Split sheet history
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        {rows === null ? (
          <div className="h-40 animate-pulse" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-500 mt-3">No split sheet yet.</p>
        ) : (
          <ol className="mt-3 space-y-3 text-sm">
            {rows.map((v, i) => {
              const waiting = v.shares.filter((s) => !v.signatures.some((g) => g.id === s.id));
              return (
                <li key={v.version} className="rounded-xl border border-gray-200 dark:border-zinc-800 p-3" data-testid={`version-${v.version}`}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <b className="text-gray-900 dark:text-white">
                      v{v.version}
                      {i === 0 ? " · current" : ""}
                    </b>
                    <span className="text-xs text-gray-500">
                      {stamp(v.createdAt)}
                      {v.by ? ` · ${v.by}` : ""}
                    </span>
                  </div>
                  {v.note && <p className="text-xs text-gray-500 mt-0.5">{v.note}</p>}
                  <ul className="mt-1 text-gray-700 dark:text-gray-300">
                    {v.changes.length ? v.changes.map((c) => <li key={c}>• {c}</li>) : <li>• Same shares, details updated</li>}
                  </ul>
                  <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                    {v.signatures.length ? `Signed by ${v.signatures.map((g) => `${g.name} (${short(g.at)})`).join(", ")}` : "Not signed"}
                    {v.status === "pending" && waiting.length ? ` · waiting for ${waiting.map((s) => s.name).join(", ")}` : ""}
                    {v.status === "signed" ? " · locked" : ""}
                    {v.status === "superseded" && i > 0 ? ` · replaced by v${rows[i - 1].version}` : ""}
                  </p>
                  <a href={`/api/writers/${songId}/splits/pdf?v=${v.version}`} className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-gray-600 dark:text-gray-400 hover:text-emerald-700">
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    PDF
                  </a>
                </li>
              );
            })}
          </ol>
        )}
        <p className="mt-3 text-xs text-gray-500">Each signature stores the typed name, the time and a fingerprint of exactly what was signed. Signed versions can&apos;t be edited: a change makes a new version.</p>
      </div>
    </div>
  );
}
