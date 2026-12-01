"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SurveyControls({ id, active, rewardDays }: { id: string; active: boolean; rewardDays: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [reward, setReward] = useState(String(rewardDays));
  const [msg, setMsg] = useState("");

  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    const r = await fetch(`/api/admin/surveys/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg(r.ok ? "Saved." : d.error ?? "Couldn't save.");
    if (r.ok) router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <a href={`/api/admin/surveys/${id}/export`} className="px-4 py-2 rounded-full font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500">Download CSV</a>
      <button type="button" disabled={busy} onClick={() => save({ active: !active })} className={`px-4 py-2 rounded-full font-bold ${active ? "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-red-400" : "text-white bg-emerald-600 hover:bg-emerald-700"}`}>
        {active ? "Pause" : "Start showing"}
      </button>
      <label className="flex items-center gap-1.5 text-gray-600 dark:text-gray-400">
        Reward
        <select value={reward} onChange={(e) => { setReward(e.target.value); save({ reward_days: Number(e.target.value) }); }} disabled={busy} className="rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1.5">
          {[0, 7, 14, 30].map((d) => <option key={d} value={d}>{d === 0 ? "None" : `${d} days Pro`}</option>)}
        </select>
      </label>
      {msg && <span role="status" className="text-xs text-gray-500">{msg}</span>}
    </div>
  );
}
