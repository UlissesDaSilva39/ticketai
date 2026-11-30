"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Globe, Lock, X } from "lucide-react";
import { GROUP_CATEGORIES, GROUP_LIMITS } from "@/lib/groups/catalog";

const field = "w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const label = "block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1";

export default function CreateGroupModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ name: "", description: "", category: "", city: "", visibility: "public", rules: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; upgrade?: boolean } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await fetch("/api/groups", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setBusy(false);
      setError({ text: d.error ?? "Something went wrong. Please try again.", upgrade: d.upgrade });
      return;
    }
    router.push(`/groups/${d.slug}?welcome=1`);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="cg-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={submit} className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-zinc-900 rounded-t-2xl sm:rounded-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="cg-title" className="text-xl font-bold text-gray-900 dark:text-white">Create a group</h2>
            <p className="text-sm text-gray-500">Bring your scene together. Free members can run {GROUP_LIMITS.free} group, Pro {GROUP_LIMITS.pro}, Premium {GROUP_LIMITS.premium}.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded-lg text-gray-400 hover:text-gray-700"><X className="w-5 h-5" aria-hidden="true" /></button>
        </div>
        <div>
          <label htmlFor="cg-name" className={label}>Group name</label>
          <input id="cg-name" required minLength={3} maxLength={80} value={f.name} onChange={set("name")} className={field} placeholder="e.g. Manchester Drum & Bass" />
        </div>
        <div>
          <label htmlFor="cg-desc" className={label}>What is it about?</label>
          <textarea id="cg-desc" required minLength={20} maxLength={500} rows={3} value={f.description} onChange={set("description")} className={field} placeholder="Who should join and what you'll share." />
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="cg-cat" className={label}>Who is it for?</label>
            <select id="cg-cat" required value={f.category} onChange={set("category")} className={field}>
              <option value="">Choose…</option>
              {Object.entries(GROUP_CATEGORIES).map(([id, l]) => <option key={id} value={id}>{l}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cg-city" className={label}>City <span className="font-normal text-gray-500">(optional)</span></label>
            <input id="cg-city" maxLength={60} value={f.city} onChange={set("city")} className={field} placeholder="e.g. Bristol" />
          </div>
        </div>
        <fieldset>
          <legend className={label}>Who can see posts?</legend>
          <div className="grid sm:grid-cols-2 gap-2">
            {[
              { v: "public", Icon: Globe, t: "Public", d: "Anyone can find it and read posts. Best for growth." },
              { v: "private", Icon: Lock, t: "Private", d: "You approve who joins. Only members read posts." },
            ].map(({ v, Icon, t, d }) => (
              <label key={v} className={`flex gap-2 p-3 rounded-xl border cursor-pointer ${f.visibility === v ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                <input type="radio" name="visibility" value={v} checked={f.visibility === v} onChange={set("visibility")} className="sr-only" />
                <Icon className="w-5 h-5 text-emerald-600 flex-none" aria-hidden="true" />
                <span><span className="block font-semibold text-sm text-gray-900 dark:text-white">{t}</span><span className="block text-xs text-gray-500">{d}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="cg-rules" className={label}>Group rules <span className="font-normal text-gray-500">(optional)</span></label>
          <textarea id="cg-rules" maxLength={2000} rows={2} value={f.rules} onChange={set("rules")} className={field} placeholder="e.g. Be kind. No spam. Include a link when asking for feedback." />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error.text} {error.upgrade && <Link href="/pro" className="font-bold underline text-emerald-700 dark:text-emerald-400">See plans</Link>}
          </p>
        )}
        <button type="submit" disabled={busy} className="w-full py-3 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60">{busy ? "Creating…" : "Create group"}</button>
        <p className="text-xs text-gray-500 text-center">Groups follow the GRID <Link href="/terms" className="underline">Terms</Link>. Admins can remove posts and members.</p>
      </form>
    </div>
  );
}
