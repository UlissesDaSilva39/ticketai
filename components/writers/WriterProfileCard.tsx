"use client";

import { useEffect, useState } from "react";
import { PenLine } from "lucide-react";
import { WRITER_ROLES, roleName } from "@/lib/writers/core";

type Profile = { roles: string[]; genres: string[]; bio: string | null; openToCowrite: boolean; hireRate: string | null };
const input = "rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-gray-900 dark:text-white";

/** "Your writer profile": what co-writers see in Find co-writers. */
export default function WriterProfileCard({ compact = false, onSaved }: { compact?: boolean; onSaved?: () => void }) {
  const [p, setP] = useState<Profile | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ roles: [] as string[], genres: "", bio: "", openToCowrite: true, hireRate: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    fetch("/api/writers/profile", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (live) setP(d?.ready ? d.profile : null); }).catch(() => live && setP(null));
    return () => { live = false; };
  }, []);
  if (p === undefined) return null;
  const start = () => { setF({ roles: p?.roles ?? [], genres: (p?.genres ?? []).join(", "), bio: p?.bio ?? "", openToCowrite: p?.openToCowrite ?? true, hireRate: p?.hireRate ?? "" }); setErr(""); setEditing(true); };
  async function save() {
    setBusy(true); setErr("");
    const r = await fetch("/api/writers/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok) { setP({ roles: f.roles, genres: f.genres.split(",").map((g) => g.trim()).filter(Boolean), bio: f.bio || null, openToCowrite: f.openToCowrite, hireRate: f.hireRate || null }); setEditing(false); onSaved?.(); }
    else setErr(j.error || "Couldn't save.");
  }
  return (
    <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" data-testid="writer-profile">
      <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500 flex items-center gap-1"><PenLine className="w-3.5 h-3.5" aria-hidden="true" />Your writer profile</h2>
      {editing ? (
        <div className="mt-2 space-y-2">
          <fieldset><legend className="text-sm font-semibold text-gray-800 dark:text-gray-200">What you do</legend>
            <div className="mt-1 flex flex-wrap gap-1">{WRITER_ROLES.filter((r) => r.id !== "other").map((r) => { const on = f.roles.includes(r.id); return <button key={r.id} type="button" aria-pressed={on} onClick={() => setF({ ...f, roles: on ? f.roles.filter((x) => x !== r.id) : [...f.roles, r.id] })} className={`rounded-full px-3 py-1 text-xs font-bold ${on ? "bg-emerald-700 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{r.label}</button>; })}</div>
          </fieldset>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Genres (comma separated)<input maxLength={160} value={f.genres} onChange={(e) => setF({ ...f, genres: e.target.value })} className={`${input} mt-1 w-full`} /></label>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">About you<textarea maxLength={500} rows={compact ? 2 : 3} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} className={`${input} mt-1 w-full`} /></label>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Available for hire (optional)<input maxLength={80} value={f.hireRate} onChange={(e) => setF({ ...f, hireRate: e.target.value })} placeholder="e.g. Arrangements from £150" className={`${input} mt-1 w-full`} /></label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><input type="checkbox" checked={f.openToCowrite} onChange={(e) => setF({ ...f, openToCowrite: e.target.checked })} />Show me in Find co-writers</label>
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
          <div className="flex gap-2"><button type="button" onClick={save} disabled={busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-1.5 disabled:opacity-60">{busy ? "Saving…" : "Save"}</button><button type="button" onClick={() => setEditing(false)} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-1.5">Cancel</button></div>
        </div>
      ) : p ? (
        <div className="mt-2 text-sm">
          <p className="font-semibold text-gray-900 dark:text-white">{p.roles.map(roleName).join(" · ")}</p>
          {p.genres.length > 0 && <p className="text-xs text-gray-500">{p.genres.join(", ")}</p>}
          {p.hireRate && <p className="text-xs text-emerald-700 mt-1">{p.hireRate}</p>}
          <p className="text-xs text-gray-500 mt-1">{p.openToCowrite ? "Shown in Find co-writers" : "Hidden from Find co-writers"}</p>
          <button type="button" onClick={start} className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Edit</button>
        </div>
      ) : (
        <div className="mt-2 text-sm">
          <p className="text-gray-700 dark:text-gray-300">Let co-writers find you: say what you do, your genres, and if you&apos;re available for hire.</p>
          <button type="button" onClick={start} className="mt-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5">Set up my writer profile</button>
        </div>
      )}
    </section>
  );
}
