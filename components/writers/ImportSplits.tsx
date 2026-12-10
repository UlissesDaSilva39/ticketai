"use client";
import { useState } from "react";
import { Upload, X } from "lucide-react";
import { WRITER_ROLES } from "@/lib/writers/core";

type Match = { id: string; name: string; username: string | null };
type Line = { line: number; who: string; role: string; pct: number; matches: Match[]; inRoom: boolean };
const EXAMPLE = "name, role, share\nMaya Okafor, composer, 45\n@kofim, producer, 25\nAmara Osei, topliner, 30";

/** Paste or upload a split sheet; GRID matches each line to a member, then everyone accepts in the app. */
export default function ImportSplits({ songId, onClose, onDone }: { songId: string; onClose: () => void; onDone: (text: string) => void }) {
  const [csv, setCsv] = useState("");
  const [lines, setLines] = useState<Line[] | null>(null);
  const [picks, setPicks] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function preview() {
    setBusy(true);
    setErrors([]);
    const r = await fetch(`/api/writers/${songId}/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErrors([j.error || "Couldn't read that."]);
    setLines(j.rows ?? []);
    setErrors(j.errors ?? []);
    setPicks(Object.fromEntries((j.rows ?? []).filter((l: Line) => l.matches.length === 1).map((l: Line) => [l.line, l.matches[0].id])));
  }

  async function confirm() {
    if (!lines) return;
    setBusy(true);
    const rows = lines.map((l) => ({ userId: picks[l.line] ?? "", role: l.role, pct: l.pct }));
    const r = await fetch(`/api/writers/${songId}/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows, confirm: true }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErrors([j.error || "Couldn't import."]);
    onDone(j.invited ? `Imported. ${j.invited} writer${j.invited === 1 ? " was" : "s were"} invited to accept the split; it becomes the new version when they have.` : `Imported as split sheet v${j.version}. Everyone on it has been asked to sign.`);
  }

  async function file(f: File | undefined) {
    if (!f) return;
    setCsv((await f.text()).slice(0, 5000));
  }

  const ready = !!lines && lines.length > 0 && errors.length === 0 && lines.every((l) => picks[l.line]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="import-title">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 p-5" data-testid="import-splits">
        <div className="flex items-center justify-between">
          <h2 id="import-title" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Upload className="w-5 h-5" aria-hidden="true" />
            Import a split sheet
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-1">One line per writer: name (or @username), role, share. Shares must add up to 100%. Writers who aren&apos;t in the room yet are invited to accept; nothing changes until they do.</p>
        <textarea value={csv} onChange={(e) => { setCsv(e.target.value); setLines(null); }} rows={6} placeholder={EXAMPLE} aria-label="Split sheet lines" className="mt-3 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-3 font-mono text-xs" />
        <label className="mt-1 inline-block text-xs font-semibold text-emerald-700 cursor-pointer">
          or upload a .csv file
          <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => file(e.target.files?.[0])} />
        </label>

        {lines && (
          <ul className="mt-3 space-y-2 text-sm" data-testid="import-lines">
            {lines.map((l) => (
              <li key={l.line} className="flex flex-wrap items-center gap-2">
                <span className="w-40 truncate font-semibold">{l.who}</span>
                <span className="text-xs text-gray-500 w-24">{WRITER_ROLES.find((r) => r.id === l.role)?.label ?? l.role} · {l.pct}%</span>
                {l.matches.length === 0 ? (
                  <span className="text-xs font-semibold text-red-600">No GRID member found. Use their @username.</span>
                ) : l.matches.length === 1 ? (
                  <span className="text-xs font-semibold text-emerald-700">✓ {l.inRoom ? "in the room" : `matched ${l.matches[0].username ? "@" + l.matches[0].username : l.matches[0].name}`}</span>
                ) : (
                  <select value={picks[l.line] ?? ""} onChange={(e) => setPicks({ ...picks, [l.line]: e.target.value })} className="text-xs rounded border border-amber-400 px-1 py-0.5">
                    <option value="">{l.matches.length} members with this name, pick one</option>
                    {l.matches.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                        {m.username ? ` (@${m.username})` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            ))}
          </ul>
        )}
        {errors.length > 0 && (
          <ul role="alert" className="mt-3 text-sm text-red-600 space-y-1">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex gap-2">
          {!lines ? (
            <button type="button" onClick={preview} disabled={busy || !csv.trim()} className="rounded-full bg-emerald-600 text-white font-bold px-4 py-2 text-sm disabled:opacity-50">
              {busy ? "Checking…" : "Check"}
            </button>
          ) : (
            <>
              <button type="button" onClick={confirm} disabled={busy || !ready} className="rounded-full bg-emerald-600 text-white font-bold px-4 py-2 text-sm disabled:opacity-50">
                {busy ? "Importing…" : "Import and send for signing"}
              </button>
              <button type="button" onClick={() => setLines(null)} className="rounded-full border border-gray-300 font-bold px-4 py-2 text-sm">
                Edit
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
