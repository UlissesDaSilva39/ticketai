"use client";

// Optional birthday (day and month only) for "Celebrate your people" in Messages.
// Saved on its own, so it never gets in the way of the rest of the profile form.
import { useEffect, useState } from "react";
import { Cake } from "lucide-react";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const sel = "w-full px-3 py-2 border border-gray-300 dark:border-zinc-700 rounded-xl bg-white dark:bg-zinc-900 text-sm outline-none focus:border-black";

export default function BirthdayField() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [month, setMonth] = useState(0);
  const [day, setDay] = useState(0);
  const [visible, setVisible] = useState(true);
  const [had, setHad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/profile/birthday", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { ready: false })).then((j) => {
      if (!live) return;
      setReady(!!j.ready);
      if (j.birthday) { setMonth(j.birthday.month); setDay(j.birthday.day); setVisible(j.birthday.visible); setHad(true); }
    }).catch(() => live && setReady(false));
    return () => { live = false; };
  }, []);
  if (!ready) return null;

  async function save(remove = false) {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/profile/birthday", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(remove ? { remove: true } : { month, day, visible }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: j.error || "Couldn't save." });
    if (remove) { setMonth(0); setDay(0); setHad(false); setMsg({ ok: true, text: "Birthday removed." }); }
    else { setHad(true); setMsg({ ok: true, text: "Birthday saved." }); }
  }

  return (
    <div className="rounded-xl border border-gray-200 dark:border-zinc-800 p-4" data-testid="birthday-field">
      <p className="text-sm font-medium text-gray-900 dark:text-white flex items-center gap-1.5"><Cake className="w-4 h-4 text-pink-500" aria-hidden="true" />Birthday (optional)</p>
      <p className="text-xs text-gray-500 mt-0.5">Day and month only. People you know on GRID can wish you happy birthday in Messages.</p>
      <div className="mt-3 grid grid-cols-2 gap-3 max-w-sm">
        <select aria-label="Birthday day" value={day} onChange={(e) => setDay(Number(e.target.value))} className={sel} data-testid="birthday-day">
          <option value={0}>Day</option>
          {Array.from({ length: month ? DAYS[month - 1] : 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
        </select>
        <select aria-label="Birthday month" value={month} onChange={(e) => { const m = Number(e.target.value); setMonth(m); if (m && day > DAYS[m - 1]) setDay(DAYS[m - 1]); }} className={sel} data-testid="birthday-month">
          <option value={0}>Month</option>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="accent-emerald-600" data-testid="birthday-visible" />
        Show my birthday to people I know (people I chat with or follow each other with)
      </label>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-xs ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => save()} disabled={busy || !month || !day} className="rounded-full bg-black text-white text-xs font-medium px-4 py-2 disabled:opacity-40" data-testid="birthday-save">{busy ? "Saving…" : "Save birthday"}</button>
        {had && <button type="button" onClick={() => save(true)} disabled={busy} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-medium px-4 py-2" data-testid="birthday-remove">Remove</button>}
      </div>
    </div>
  );
}
