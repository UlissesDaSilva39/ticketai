"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type Day = { weekday: number; active: boolean; start_time: string; end_time: string; slot_minutes: number };
const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const btn = "px-3.5 py-2 rounded-xl text-sm font-bold disabled:opacity-50";
const primary = `${btn} bg-emerald-600 hover:bg-emerald-700 text-white`;
const outline = `${btn} border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500`;

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

/** Reply by email, or change the status of a "Talk to a person" request. */
export function RequestActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setNote("");
    try {
      const d = await send(`/api/admin/support/requests/${id}`, "PATCH", body);
      if (body.reply) setNote(d.emailed ? "Reply sent by email." : "Saved, but the email couldn't be sent (check RESEND_API_KEY). Reply from your inbox instead.");
      setReply("");
      router.refresh();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 space-y-2">
      <label className="block">
        <span className="sr-only">Reply</span>
        <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} maxLength={8000} placeholder="Write a reply. It's emailed to the customer." className="w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || reply.trim().length < 2} onClick={() => act({ reply })} className={primary}>Send reply</button>
        {status !== "closed" && <button type="button" disabled={busy} onClick={() => act({ status: "closed" })} className={outline}>Close without reply</button>}
        {status !== "open" && <button type="button" disabled={busy} onClick={() => act({ status: "open" })} className={outline}>Reopen</button>}
      </div>
      {note && <p className="text-xs text-gray-600 dark:text-gray-400" role="status">{note}</p>}
    </div>
  );
}

/** Mark a booked call as done, or cancel it (the customer is emailed). */
export function BookingActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const act = async (s: string) => {
    if (s === "cancelled" && !window.confirm("Cancel this call? The customer will get an email.")) return;
    setBusy(true);
    try {
      await send(`/api/admin/support/bookings/${id}`, "PATCH", { status: s });
      router.refresh();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };
  if (status !== "booked") return <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 capitalize">{status}</span>;
  return (
    <div className="flex gap-2">
      <button type="button" disabled={busy} onClick={() => act("done")} className={primary}>Done</button>
      <button type="button" disabled={busy} onClick={() => act("cancelled")} className={outline}>Cancel</button>
    </div>
  );
}

/** Weekly hours (UK time) that people can book calls in. */
export function HoursEditor({ initial }: { initial: Day[] }) {
  const router = useRouter();
  const [days, setDays] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const set = (w: number, patch: Partial<Day>) => setDays((ds) => ds.map((d) => (d.weekday === w ? { ...d, ...patch } : d)));
  const save = async () => {
    setBusy(true);
    setNote("");
    try {
      await send("/api/admin/support/availability", "PUT", { days });
      setNote("Saved. New times show in Remi straight away.");
      router.refresh();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };
  const input = "rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1.5 text-sm text-gray-900 dark:text-white disabled:opacity-40";
  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {days.map((d) => (
          <li key={d.weekday} className="flex flex-wrap items-center gap-3">
            <label className="w-32 flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-200">
              <input type="checkbox" checked={d.active} onChange={(e) => set(d.weekday, { active: e.target.checked })} className="w-4 h-4 accent-emerald-600" />
              {DAY[d.weekday]}
            </label>
            <label className="text-sm text-gray-600 dark:text-gray-400">From <input type="time" value={d.start_time} disabled={!d.active} onChange={(e) => set(d.weekday, { start_time: e.target.value })} className={input} aria-label={`${DAY[d.weekday]} start`} /></label>
            <label className="text-sm text-gray-600 dark:text-gray-400">to <input type="time" value={d.end_time} disabled={!d.active} onChange={(e) => set(d.weekday, { end_time: e.target.value })} className={input} aria-label={`${DAY[d.weekday]} end`} /></label>
            <label className="text-sm text-gray-600 dark:text-gray-400">
              <select value={d.slot_minutes} disabled={!d.active} onChange={(e) => set(d.weekday, { slot_minutes: Number(e.target.value) })} className={input} aria-label={`${DAY[d.weekday]} call length`}>
                {[15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m}-minute calls</option>)}
              </select>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3">
        <button type="button" disabled={busy} onClick={save} className={primary}>Save hours</button>
        {note && <p className="text-xs text-gray-600 dark:text-gray-400" role="status">{note}</p>}
      </div>
    </div>
  );
}
