"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing } from "lucide-react";

/** "Remind me" for a GRID Session: we notify the person when the host presses Start. */
export default function RemindButton({
  id,
  initialMine,
  initialGoing,
  signedIn,
  isHost = false,
  className = "",
  showCount = false,
}: {
  id: string;
  initialMine: boolean;
  initialGoing: number;
  signedIn: boolean;
  isHost?: boolean;
  className?: string;
  showCount?: boolean;
}) {
  const router = useRouter();
  const [mine, setMine] = useState(initialMine);
  const [going, setGoing] = useState(initialGoing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (isHost) return showCount ? <span className="text-xs font-semibold text-gray-500">{going} going</span> : null;

  async function toggle() {
    if (!signedIn) return router.push(`/login?redirect=${encodeURIComponent(`/live/${id}`)}`);
    setBusy(true);
    setError("");
    const r = await fetch(`/api/live/${id}/rsvp`, { method: mine ? "DELETE" : "POST" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) return setError(d.error || "Couldn't save. Try again.");
    setMine(!!d.mine);
    setGoing(d.going ?? going);
  }

  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={mine}
        className={`inline-flex items-center justify-center gap-1.5 rounded-full text-sm font-bold transition-colors disabled:opacity-60 ${mine ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200 hover:border-emerald-500 hover:text-emerald-700"} ${className || "px-4 py-2"}`}
      >
        {mine ? <BellRing className="w-4 h-4" aria-hidden="true" /> : <Bell className="w-4 h-4" aria-hidden="true" />}
        {mine ? "We'll remind you" : "Remind me"}
        {showCount && going > 0 && <span className="font-semibold text-gray-500">· {going}</span>}
      </button>
      {error && <span role="alert" className="text-xs text-red-600 mt-1">{error}</span>}
    </span>
  );
}
