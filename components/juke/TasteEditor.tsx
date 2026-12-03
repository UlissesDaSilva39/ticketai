"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { JUKE_GENRES } from "@/lib/juke/core";

/** "Your taste": tap genres you like. Saved for JUKE. */
export function TasteEditor({ saved, fromProfile }: { saved: string[]; fromProfile: string[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>(saved);
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");
  const toggle = async (id: string) => {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(0, 12);
    setPicked(next);
    setState("saving");
    const res = await fetch("/api/juke/prefs", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ genres: next, moods: [] }) }).catch(() => null);
    setState(res?.ok ? "saved" : "error");
    if (res?.ok) router.refresh();
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Genres you like">
        {JUKE_GENRES.map((g) => {
          const on = picked.includes(g.id);
          const auto = !on && fromProfile.includes(g.id);
          return <button key={g.id} type="button" aria-pressed={on} onClick={() => toggle(g.id)} title={auto ? "From your profile" : undefined} className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${on ? "bg-emerald-600 border-emerald-600 text-white" : auto ? "border-emerald-400 text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500"}`}>{on ? "✓ " : ""}{g.label}</button>;
        })}
      </div>
      <p className="mt-1 text-[11px] text-gray-500" aria-live="polite">{state === "saving" ? "Saving…" : state === "saved" ? "Saved. Recommendations updated." : state === "error" ? "Couldn't save. Try again." : fromProfile.length ? "Light green = from your profile genre. Tap to add more." : "Tap the genres you like."}</p>
    </div>
  );
}

/** Undo everything told to JUKE (hides, not-for-me, more-like-this). */
export function ResetFeedback({ count }: { count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!count) return null;
  return (
    <button type="button" disabled={busy} onClick={async () => { if (!confirm("Forget everything you've told JUKE? Hidden items will come back.")) return; setBusy(true); await fetch("/api/juke/feedback", { method: "DELETE" }).catch(() => null); setBusy(false); router.refresh(); }} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-emerald-700">
      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />Reset what JUKE has learned ({count})
    </button>
  );
}
