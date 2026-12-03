"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { ROLES, totalPct, type AssetKind } from "@/lib/rights/core";

type Share = { party_name: string; username: string; role: string; share_pct: string; pro: string; ipi: string };
export type RightsInitial = {
  id?: string; title?: string; iswc?: string | null; isrc?: string | null; alt_titles?: string | null; artist_name?: string | null; label?: string | null; release_date?: string | null; work_id?: string | null; notes?: string | null;
  shares?: { party_name: string; username?: string | null; role: string; share_pct: number | string; pro?: string | null; ipi?: string | null }[];
};

const input = "w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";

/** Register (or edit) a song or a recording and its splits. */
export default function RightsForm({ kind, initial, myName, myUsername, works }: { kind: AssetKind; initial?: RightsInitial; myName: string; myUsername: string | null; works: { id: string; title: string }[] }) {
  const router = useRouter();
  const roles = ROLES[kind];
  const [f, setF] = useState({
    title: initial?.title ?? "", code: (kind === "work" ? initial?.iswc : initial?.isrc) ?? "", alt_titles: initial?.alt_titles ?? "", artist_name: initial?.artist_name ?? "",
    label: initial?.label ?? "", release_date: initial?.release_date ?? "", work_id: initial?.work_id ?? "", notes: initial?.notes ?? "",
  });
  const [shares, setShares] = useState<Share[]>(
    initial?.shares?.length
      ? initial.shares.map((s) => ({ party_name: s.party_name, username: s.username ?? "", role: s.role, share_pct: String(s.share_pct), pro: s.pro ?? "", ipi: s.ipi ?? "" }))
      : [{ party_name: myName, username: myUsername ?? "", role: roles[0].id, share_pct: "100", pro: "", ipi: "" }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const total = totalPct(shares.map((s) => ({ share_pct: Number(s.share_pct) || 0 })));
  const set = (i: number, k: keyof Share, v: string) => setShares((xs) => xs.map((s, j) => (j === i ? { ...s, [k]: v } : s)));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = { kind, ...f, iswc: kind === "work" ? f.code : undefined, isrc: kind === "recording" ? f.code : undefined, shares: shares.map((s) => ({ ...s, share_pct: Number(s.share_pct) })) };
    const res = await fetch(initial?.id ? `/api/rights/${kind}/${initial.id}` : "/api/rights", { method: initial?.id ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(d?.error || "Couldn't save. Try again.");
    router.push(`/rights/${kind}/${initial?.id ?? d.id}${d.warning ? `?warning=${encodeURIComponent(d.warning)}` : ""}`);
    router.refresh();
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <section className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 space-y-3">
        <h2 className="font-bold text-gray-900 dark:text-white">{kind === "work" ? "The song" : "The recording"}</h2>
        <label className="block text-sm font-medium">Title *<input required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={`mt-1 ${input}`} /></label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-sm font-medium">{kind === "work" ? "ISWC (if it has one)" : "ISRC (if it has one)"}
            <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder={kind === "work" ? "T-123.456.789-0" : "GB-ABC-26-00001"} className={`mt-1 ${input} font-mono`} />
          </label>
          {kind === "work" ? (
            <label className="block text-sm font-medium">Other titles<input maxLength={300} value={f.alt_titles} onChange={(e) => setF({ ...f, alt_titles: e.target.value })} className={`mt-1 ${input}`} /></label>
          ) : (
            <label className="block text-sm font-medium">Artist name<input maxLength={200} value={f.artist_name} onChange={(e) => setF({ ...f, artist_name: e.target.value })} className={`mt-1 ${input}`} /></label>
          )}
        </div>
        {kind === "recording" && (
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="block text-sm font-medium">Label<input maxLength={200} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} className={`mt-1 ${input}`} /></label>
            <label className="block text-sm font-medium">Release date<input type="date" value={f.release_date} onChange={(e) => setF({ ...f, release_date: e.target.value })} className={`mt-1 ${input}`} /></label>
            <label className="block text-sm font-medium">Recording of which song?
              <select value={f.work_id} onChange={(e) => setF({ ...f, work_id: e.target.value })} className={`mt-1 ${input}`}><option value="">Not linked</option>{works.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</select>
            </label>
          </div>
        )}
        <label className="block text-sm font-medium">Notes<textarea rows={2} maxLength={2000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={`mt-1 ${input}`} /></label>
      </section>

      <section className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-gray-900 dark:text-white">{kind === "work" ? "Songwriting splits" : "Master ownership"}</h2>
          <span className={`text-sm font-bold tabular-nums ${total === 100 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700"}`} aria-live="polite">Total {total}%{total === 100 ? " ✓" : " (must be 100%)"}</span>
        </div>
        <p className="text-xs text-gray-500 mb-3">{kind === "work" ? "Who wrote the song (words and music) and their share. Add their @username if they're on GRID so they can see it too." : "Who owns the recording itself (the master) and their share."}</p>
        <div className="space-y-3">
          {shares.map((s, i) => (
            <fieldset key={i} className="grid grid-cols-12 gap-2 items-end rounded-xl bg-gray-50 dark:bg-gray-950 p-3">
              <legend className="sr-only">Person {i + 1}</legend>
              <label className="col-span-12 sm:col-span-4 text-xs font-medium">Name<input required maxLength={120} value={s.party_name} onChange={(e) => set(i, "party_name", e.target.value)} className={`mt-1 ${input}`} /></label>
              <label className="col-span-6 sm:col-span-3 text-xs font-medium">GRID @username<input maxLength={40} value={s.username} onChange={(e) => set(i, "username", e.target.value)} placeholder="optional" className={`mt-1 ${input}`} /></label>
              <label className="col-span-6 sm:col-span-3 text-xs font-medium">Role<select value={s.role} onChange={(e) => set(i, "role", e.target.value)} className={`mt-1 ${input}`}>{roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
              <label className="col-span-8 sm:col-span-1 text-xs font-medium">Share %<input required inputMode="decimal" value={s.share_pct} onChange={(e) => set(i, "share_pct", e.target.value.replace(/[^0-9.]/g, ""))} className={`mt-1 ${input} tabular-nums`} /></label>
              <div className="col-span-4 sm:col-span-1 flex justify-end"><button type="button" onClick={() => setShares((xs) => xs.filter((_, j) => j !== i))} disabled={shares.length === 1} aria-label={`Remove ${s.party_name || "this person"}`} className="p-2 rounded-lg text-gray-500 hover:text-red-600 disabled:opacity-30"><Trash2 className="w-4 h-4" /></button></div>
              {kind === "work" && (
                <>
                  <label className="col-span-6 sm:col-span-3 text-xs font-medium">Society (PRO)<input maxLength={40} value={s.pro} onChange={(e) => set(i, "pro", e.target.value)} placeholder="e.g. PRS" className={`mt-1 ${input}`} /></label>
                  <label className="col-span-6 sm:col-span-3 text-xs font-medium">IPI number<input inputMode="numeric" maxLength={11} value={s.ipi} onChange={(e) => set(i, "ipi", e.target.value.replace(/\D/g, ""))} placeholder="optional" className={`mt-1 ${input} font-mono`} /></label>
                </>
              )}
            </fieldset>
          ))}
        </div>
        <button type="button" onClick={() => setShares((xs) => [...xs, { party_name: "", username: "", role: roles[0].id, share_pct: String(Math.max(0, Math.round((100 - total) * 100) / 100) || ""), pro: "", ipi: "" }])} disabled={shares.length >= 20} className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline"><Plus className="w-4 h-4" aria-hidden="true" />Add a person</button>
      </section>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="px-6 py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60">{busy ? "Saving…" : initial?.id ? "Save changes" : "Save as draft"}</button>
        <button type="button" onClick={() => router.back()} className="px-6 py-2.5 rounded-lg text-sm font-bold border border-gray-300 dark:border-gray-700">Cancel</button>
      </div>
      <p className="text-xs text-gray-500">Next you&apos;ll add evidence (like a signed split sheet) and send it to GRID to verify.</p>
    </form>
  );
}
