"use client";
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { SUBJECTS, describeChange, fmtDay, fmtValue, isPriceSubject, lockEndsAt, type TermsChange, type TermsPlan, type TermsSubject } from "@/lib/trust/terms-core";

const field = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm";
const toDateInput = (iso: string) => iso.slice(0, 10);

export default function TermsAdmin() {
  const [changes, setChanges] = useState<TermsChange[]>([]);
  const [current, setCurrent] = useState<Record<string, number>>({});
  const [earliest, setEarliest] = useState<string>("");
  const [subject, setSubject] = useState<TermsSubject>("seller_fee_rate");
  const [plan, setPlan] = useState<TermsPlan>("free");
  const [value, setValue] = useState("");
  const [date, setDate] = useState("");
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/terms", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        setChanges(d.changes ?? []);
        setCurrent(d.current ?? {});
        setEarliest(d.earliest ?? "");
        setDate((v) => v || toDateInput(d.earliest ?? new Date().toISOString()));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [version]);

  const price = isPriceSubject(subject);
  const effPlan: TermsPlan = subject === "pro_price" ? "pro" : subject === "premium_price" ? "premium" : plan;
  const now = current[`${subject}:${effPlan}`];
  // Fees are typed as a percentage, prices in pounds.
  const newValue = value === "" ? NaN : price ? Math.round(Number(value) * 100) : Number(value) / 100;

  async function save() {
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/admin/terms", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, plan: effPlan, newValue, effectiveAt: date ? new Date(date + "T00:00:00Z").toISOString() : "", summary }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: d.error || "Couldn't save." });
    setMsg({ ok: true, text: `Scheduled. ${d.notified ?? 0} member${d.notified === 1 ? "" : "s"} told in the app; emails go out tomorrow morning.` });
    setValue("");
    setSummary("");
    load();
  }

  async function cancel(id: string) {
    if (!window.confirm("Cancel this change? Everyone who was told will get a notice that nothing changes.")) return;
    const r = await fetch(`/api/admin/terms/${id}`, { method: "DELETE", credentials: "include" });
    const d = await r.json().catch(() => ({}));
    setMsg(r.ok ? { ok: true, text: "Change cancelled." } : { ok: false, text: d.error || "Couldn't cancel." });
    load();
  }

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <p className="font-bold text-gray-900 dark:text-white">Schedule a change</p>
        <div className="mt-3 grid sm:grid-cols-2 gap-3 text-sm">
          <label className="block">
            <span className="text-xs font-bold text-gray-500">What</span>
            <select className={field} value={subject} onChange={(e) => setSubject(e.target.value as TermsSubject)}>
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {!price && (
            <label className="block">
              <span className="text-xs font-bold text-gray-500">For sellers on</span>
              <select className={field} value={plan} onChange={(e) => setPlan(e.target.value as TermsPlan)}>
                <option value="free">Free</option>
                <option value="pro">Pro</option>
                <option value="premium">Premium</option>
              </select>
            </label>
          )}
          <label className="block">
            <span className="text-xs font-bold text-gray-500">
              New value {price ? "(£ a month)" : "(%)"} · now {now === undefined ? "…" : fmtValue(subject, now)}
            </span>
            <input className={field} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={price ? "5.99" : "12"} />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-gray-500">Starts on (earliest {earliest ? fmtDay(earliest) : "…"})</span>
            <input className={field} type="date" min={earliest ? toDateInput(earliest) : undefined} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-bold text-gray-500">Why (shown to members, optional)</span>
            <input className={field} maxLength={600} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="For example: to cover higher card fees." />
          </label>
        </div>
        <p className="mt-3 text-xs text-gray-600 dark:text-zinc-400 flex gap-1">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          Can&apos;t start sooner than 30 days. Members who joined before the start date are locked at the old terms for 12 months automatically.
          {price ? " Price changes are announcements: Stripe keeps existing subscribers on their current price; update the plan price for new members on the start date." : ""}
        </p>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" onClick={save} disabled={busy || !value || !date} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 text-sm disabled:opacity-50">
            {busy ? "Saving…" : "Save and notify members"}
          </button>
          {msg && (
            <span role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>
              {msg.text}
            </span>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <p className="px-5 py-3 font-bold text-gray-900 dark:text-white">Scheduled and past changes</p>
        {changes.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gray-500">No changes yet.</p>
        ) : (
          <ul>
            {changes.map((c) => {
              const started = new Date(c.effective_at) <= new Date();
              return (
                <li key={c.id} className="px-5 py-3 border-t border-gray-100 dark:border-zinc-800 text-sm flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <b className="text-gray-900 dark:text-white">
                      {fmtDay(c.effective_at)}: {describeChange(c)}
                    </b>
                    <span className="block text-xs text-gray-500">
                      From {fmtValue(c.subject, c.old_value)}. Existing members keep it until {fmtDay(lockEndsAt(c))}.
                      {c.cancelled_at ? " · Cancelled" : started ? " · Started" : " · Scheduled"}
                    </span>
                  </span>
                  {!c.cancelled_at && !started && (
                    <button type="button" onClick={() => cancel(c.id)} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-3 py-1 text-xs">
                      Cancel change
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
