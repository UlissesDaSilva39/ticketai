"use client";
import { useEffect, useState } from "react";
import { CATEGORIES, type CategoryId, type Channel, type NotificationPrefs } from "@/lib/trust/categories";

type State = { prefs: NotificationPrefs; emailBackup: boolean };

function Toggle({ on, locked, label, onClick, disabled }: { on: boolean; locked?: boolean; label: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={locked ? "Always on in the app" : undefined}
      onClick={locked ? undefined : onClick}
      disabled={disabled || locked}
      className={`inline-flex h-6 w-11 items-center rounded-full px-0.5 transition-colors ${on ? "bg-emerald-600 justify-end" : "bg-gray-300 dark:bg-zinc-700 justify-start"} ${locked ? "opacity-60 cursor-not-allowed" : ""}`}
    >
      <span className="h-5 w-5 rounded-full bg-white shadow" />
    </button>
  );
}

/** Two switches per category (in the app / by email), plus the email backup. Saves on every change. */
export default function NotificationSettingsForm() {
  const [state, setState] = useState<State | null>(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/trust/notifications", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setState({ prefs: d.prefs, emailBackup: d.emailBackup }))
      .catch(() => setNote({ ok: false, text: "Couldn't load your settings. Refresh to try again." }));
  }, []);

  async function save(next: State) {
    const before = state;
    setState(next);
    setSaving(true);
    setNote(null);
    const r = await fetch("/api/trust/notifications", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => null);
    setSaving(false);
    if (!r || !r.ok) {
      setState(before);
      setNote({ ok: false, text: "Couldn't save. Please try again." });
    } else setNote({ ok: true, text: "Saved" });
  }

  const flip = (c: CategoryId, ch: Channel) => state && save({ ...state, prefs: { ...state.prefs, [c]: { ...state.prefs[c], [ch]: !state.prefs[c][ch] } } });

  if (!state) return <div className="rounded-2xl border border-gray-200 dark:border-zinc-800 h-96 animate-pulse" aria-busy="true" />;

  return (
    <div>
      <div className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="grid grid-cols-[1fr_64px_64px] sm:grid-cols-[1fr_80px_80px] px-4 sm:px-5 py-2 bg-gray-50 dark:bg-zinc-800/50 text-xs font-bold uppercase text-gray-500 dark:text-zinc-400">
          <span>What</span>
          <span className="text-center">In app</span>
          <span className="text-center">Email</span>
        </div>
        {CATEGORIES.map((c) => (
          <div key={c.id} className="grid grid-cols-[1fr_64px_64px] sm:grid-cols-[1fr_80px_80px] items-center px-4 sm:px-5 py-3 border-t border-gray-100 dark:border-zinc-800 text-sm">
            <span className="pr-2">
              <b className="text-gray-900 dark:text-white">{c.label}</b>
              <span className="block text-xs text-gray-500 dark:text-zinc-400">
                {c.hint}
                {c.locked ? " · always on in the app" : ""}
              </span>
            </span>
            <span className="text-center">
              <Toggle on={c.locked ? true : state.prefs[c.id].app} locked={c.locked} label={`${c.label} in the app`} onClick={() => flip(c.id, "app")} disabled={saving} />
            </span>
            <span className="text-center">
              <Toggle on={state.prefs[c.id].email} label={`${c.label} by email`} onClick={() => flip(c.id, "email")} disabled={saving} />
            </span>
          </div>
        ))}
        <div className="border-t border-gray-100 dark:border-zinc-800 px-4 sm:px-5 py-4 bg-emerald-50/50 dark:bg-emerald-900/10">
          <div className="flex items-center justify-between gap-4 text-sm">
            <span>
              <b className="text-gray-900 dark:text-white">Email backup</b>
              <span className="block text-xs text-gray-600 dark:text-zinc-400">
                If you haven&apos;t opened an important update (an order, a dispute, a signature request) in the app within 24 hours, we email it to you. At most one email a day.
              </span>
            </span>
            <Toggle on={state.emailBackup} label="Email backup" onClick={() => save({ ...state, emailBackup: !state.emailBackup })} disabled={saving} />
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs text-gray-500 dark:text-zinc-400 min-h-[1rem]" role="status">
        {saving ? "Saving…" : note ? <span className={note.ok ? "" : "text-red-600"}>{note.text}</span> : "Money, disputes and billing always show in the app (you can still turn off their emails). Receipts and tickets are always emailed."}
      </p>
    </div>
  );
}
