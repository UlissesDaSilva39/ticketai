"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Paintbrush, Search, X } from "lucide-react";
import { STATUS_MAX, THEMES, TOP8, type ThemeId } from "@/lib/profile/space-core";

type Person = { id: string; name: string; username: string | null; avatar: string | null };
type Init = { theme: ThemeId; status: string | null; songId: string | null; top8: Person[]; wallOn: boolean };

const input = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm";
const lbl = "text-sm font-bold text-gray-900 dark:text-white";

function Face({ p }: { p: Person }) {
  // eslint-disable-next-line @next/next/no-img-element
  return p.avatar ? <img src={p.avatar} alt="" className="h-8 w-8 rounded-full object-cover shrink-0" /> : <span className="h-8 w-8 rounded-full bg-emerald-700 text-white grid place-items-center text-xs font-bold shrink-0" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>;
}

/** "Customise my space": the owner picks a theme, status line, profile song, Top 8 and turns the Wall on or off. */
export default function CustomiseSpace({ init, songs, people }: { init: Init; songs: { id: string; title: string }[]; people: Person[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeId>(init.theme);
  const [status, setStatus] = useState(init.status ?? "");
  const [song, setSong] = useState(init.songId ?? "");
  const [top, setTop] = useState<Person[]>(init.top8);
  const [wallOn, setWallOn] = useState(init.wallOn);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const matches = people.filter((p) => !top.some((t) => t.id === p.id) && (!q.trim() || `${p.name} ${p.username ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()))).slice(0, 8);

  async function save() {
    setBusy(true); setErr("");
    const r = await fetch("/api/profile/space", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme, status, songPostId: song || null, top8: top.map((t) => t.id), wallOn }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr(j.error || "Couldn't save. Try again.");
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-full bg-white/90 hover:bg-white text-gray-900 text-sm font-bold px-3.5 py-1.5 inline-flex items-center gap-1.5 shadow" data-testid="space-customise"><Paintbrush className="w-4 h-4" aria-hidden="true" />Customise my space</button>
      {open && (
        <div className="fixed inset-0 z-[80] bg-black/50 grid place-items-center p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="space-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 shadow-xl max-h-[90vh] overflow-y-auto" data-testid="space-dialog">
            <div className="sticky top-0 bg-white dark:bg-zinc-900 px-5 py-4 border-b border-gray-100 dark:border-zinc-800 flex items-center justify-between">
              <h2 id="space-title" className="text-lg font-bold text-gray-900 dark:text-white">Customise my space</h2>
              <button type="button" onClick={() => setOpen(false)} className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800" aria-label="Close"><X className="w-5 h-5" aria-hidden="true" /></button>
            </div>
            <div className="px-5 py-4 space-y-5">
              <fieldset>
                <legend className={lbl}>Colour theme</legend>
                <div className="mt-2 grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {THEMES.map((t) => (
                    <label key={t.id} className="cursor-pointer text-center">
                      <input type="radio" name="space-theme" value={t.id} checked={theme === t.id} onChange={() => setTheme(t.id)} className="sr-only peer" data-testid={`space-theme-${t.id}`} />
                      <span className={`relative block h-12 rounded-lg ${t.swatch} ring-offset-2 dark:ring-offset-zinc-900 peer-checked:ring-2 peer-checked:ring-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-500`}>{theme === t.id && <Check className="absolute inset-0 m-auto w-5 h-5 text-white" aria-hidden="true" />}</span>
                      <span className="mt-1 block text-xs text-gray-600 dark:text-gray-400">{t.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="block">
                <span className={lbl}>Status</span>
                <input value={status} maxLength={STATUS_MAX} onChange={(e) => setStatus(e.target.value)} placeholder="e.g. In the studio finishing my next single" className={`${input} mt-1`} data-testid="space-status" />
                <span className="text-xs text-gray-500">{status.length}/{STATUS_MAX}</span>
              </label>
              <label className="block">
                <span className={lbl}>Profile song</span>
                {songs.length ? (
                  <select value={song} onChange={(e) => setSong(e.target.value)} className={`${input} mt-1`} data-testid="space-song">
                    <option value="">No profile song</option>
                    {songs.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                  </select>
                ) : <span className="mt-1 block text-sm text-gray-500">Share a track with <b>Audio</b> in the post box on Home, then pick it here.</span>}
                <span className="text-xs text-gray-500">Visitors press play. It never starts by itself.</span>
              </label>
              <div>
                <p className={lbl}>Top {TOP8} <span className="font-normal text-gray-500">({top.length}/{TOP8})</span></p>
                {top.length > 0 && <ol className="mt-2 space-y-1.5" data-testid="space-top8-list">{top.map((p, i) => (
                  <li key={p.id} className="flex items-center gap-2 text-sm"><span className="w-4 text-xs text-gray-400">{i + 1}</span><Face p={p} /><span className="flex-1 truncate">{p.name}</span><button type="button" onClick={() => setTop(top.filter((t) => t.id !== p.id))} className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800" aria-label={`Remove ${p.name} from your Top ${TOP8}`}><X className="w-4 h-4" aria-hidden="true" /></button></li>
                ))}</ol>}
                {top.length < TOP8 && (people.length ? (
                  <>
                    <div className="mt-2 relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people you follow" className={`${input} pl-9`} aria-label="Search people you follow" data-testid="space-top8-search" /></div>
                    <ul className="mt-1.5 space-y-1">{matches.map((p) => (
                      <li key={p.id}><button type="button" onClick={() => setTop([...top, p])} className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-left hover:bg-gray-50 dark:hover:bg-zinc-800" data-testid="space-top8-add"><Face p={p} /><span className="flex-1 truncate">{p.name}{p.username && <span className="text-gray-500"> @{p.username}</span>}</span><span className="text-emerald-700 font-bold text-xs">Add</span></button></li>
                    ))}</ul>
                  </>
                ) : <p className="mt-1 text-sm text-gray-500">Follow people on GRID to add them to your Top {TOP8}.</p>)}
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={wallOn} onChange={(e) => setWallOn(e.target.checked)} className="mt-0.5 h-4 w-4 accent-emerald-600" data-testid="space-wall-on" />
                <span><b className="text-gray-900 dark:text-white">Wall on</b><span className="block text-xs text-gray-500">Members can leave you short messages. You can remove any post, and posts with links aren&apos;t allowed.</span></span>
              </label>
              {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
            </div>
            <div className="sticky bottom-0 bg-white dark:bg-zinc-900 px-5 py-3 border-t border-gray-100 dark:border-zinc-800 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-full px-4 py-2 text-sm font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800">Cancel</button>
              <button type="button" onClick={save} disabled={busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 text-sm disabled:opacity-60" data-testid="space-save">{busy ? "Saving…" : "Save my space"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
