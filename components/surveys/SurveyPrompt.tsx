"use client";

// GRID Surveys: a small floating card (bottom-left, so it never moves the page
// layout) that opens a short step-by-step survey.
//
// Shows only when all of these are true:
//  - the page is one the survey belongs on (lib/surveys/catalog surveyAllowedOn)
//  - the visitor has made their cookie choice (the cookie banner is gone)
//  - it's at least their 2nd visit, and they've been on the page 20s or scrolled
//  - they haven't closed it in the last 30 days or already answered it
import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useConsent } from "@/lib/consent";
import { surveyAllowedOn, type Answers, type Question, type Survey } from "@/lib/surveys/catalog";

const VISITS_KEY = "grid:visits";
const DISMISS_KEY = "grid:survey-dismissed"; // { [surveyId]: timestamp }
const DONE_KEY = "grid:survey-done"; // [surveyId]
const SNOOZE_MS = 30 * 24 * 3600 * 1000;

const read = <T,>(k: string, fallback: T): T => {
  try {
    const v = window.localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => {
  try {
    window.localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
};

export default function SurveyPrompt() {
  const path = usePathname() ?? "/";
  const consent = useConsent();
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [ready, setReady] = useState(false); // engaged enough to show
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);

  // Count visits (once per browser session).
  useEffect(() => {
    try {
      if (!window.sessionStorage.getItem("grid:visit-counted")) {
        window.sessionStorage.setItem("grid:visit-counted", "1");
        write(VISITS_KEY, read<number>(VISITS_KEY, 0) + 1);
      }
    } catch {
      /* ignore */
    }
  }, []);

  // Fetch the survey for this page once the cookie choice is made.
  useEffect(() => {
    if (!consent || !surveyAllowedOn(path) || read<number>(VISITS_KEY, 0) < 2) return;
    let live = true;
    fetch(`/api/surveys/current?path=${encodeURIComponent(path)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { survey: Survey | null }) => {
        if (!live || !d.survey) return;
        const dismissedAt = read<Record<string, number>>(DISMISS_KEY, {})[d.survey.id];
        const done = read<string[]>(DONE_KEY, []).includes(d.survey.id);
        if (done || (dismissedAt && Date.now() - dismissedAt < SNOOZE_MS)) return;
        setSurvey(d.survey);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [consent, path]);

  // Wait for 20 seconds on the page or a real scroll before showing.
  useEffect(() => {
    if (!survey || ready) return;
    const t = setTimeout(() => setReady(true), 20_000);
    const onScroll = () => window.scrollY > 400 && setReady(true);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("scroll", onScroll);
    };
  }, [survey, ready]);

  if (!survey || !ready || hidden) return null;

  function dismiss() {
    write(DISMISS_KEY, { ...read<Record<string, number>>(DISMISS_KEY, {}), [survey!.id]: Date.now() });
    setHidden(true);
  }

  return (
    <>
      {!open && (
        <aside
          aria-label="GRID survey"
          className="fixed z-40 left-3 right-3 sm:right-auto sm:left-4 sm:w-[380px] rounded-2xl bg-zinc-900 text-white shadow-2xl border border-zinc-800 p-4"
          style={{ bottom: "max(1rem, env(safe-area-inset-bottom, 0px))" }}
        >
          <button type="button" onClick={dismiss} aria-label="Close survey" className="absolute top-2 right-2 w-8 h-8 grid place-items-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10">×</button>
          <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">GRID Surveys</p>
          <p className="font-bold text-base mt-1 pr-6">{survey.title}</p>
          <p className="text-sm text-zinc-300 mt-1">{survey.intro}</p>
          {survey.reward_days > 0 && <p className="text-xs font-semibold text-emerald-300 mt-2">Finish it and get {survey.reward_days} days of GRID Pro free.</p>}
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-[11px] text-zinc-400">Your feedback helps build a better music industry.</p>
            <button type="button" onClick={() => setOpen(true)} className="flex-none px-4 py-2 rounded-full text-sm font-bold bg-emerald-600 hover:bg-emerald-700">Take Survey →</button>
          </div>
        </aside>
      )}
      {open && <SurveyPanel survey={survey} page={path} onClose={() => { setOpen(false); dismiss(); }} onDone={() => write(DONE_KEY, [...read<string[]>(DONE_KEY, []), survey.id])} />}
    </>
  );
}

function SurveyPanel({ survey, page, onClose, onDone }: { survey: Survey; page: string; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState<{ rewarded: number } | null>(null);
  const q = survey.questions[step];
  const last = step === survey.questions.length - 1;
  const value = q ? answers[q.id] : undefined;
  const answered = useMemo(() => value !== undefined && value !== "" && !(Array.isArray(value) && value.length === 0), [value]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);

  const set = (v: Answers[string]) => {
    setError(null);
    setAnswers((a) => ({ ...a, [q.id]: v }));
  };

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/surveys/${survey.id}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers, page }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't send your answers. Please try again.");
      onDone();
      setFinished({ rewarded: d.rewarded ?? 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send your answers. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const opt = (on: boolean) => `w-full text-left px-4 py-2.5 rounded-xl border text-sm transition-colors ${on ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-900 dark:text-emerald-100 font-semibold" : "border-gray-200 dark:border-zinc-700 hover:border-emerald-400 text-gray-800 dark:text-gray-200"}`;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="survey-title" className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden">
        <div className="h-1.5 bg-gray-100 dark:bg-zinc-800" aria-hidden="true">
          <div className="h-full bg-emerald-600 transition-all" style={{ width: `${finished ? 100 : (step / survey.questions.length) * 100}%` }} />
        </div>
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <p id="survey-title" className="text-[11px] font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">GRID Surveys{!finished && ` · ${step + 1} of ${survey.questions.length}`}</p>
            <button type="button" onClick={onClose} aria-label="Close survey" className="w-8 h-8 -mt-1 -mr-1 grid place-items-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-800">×</button>
          </div>

          {finished ? (
            <div className="py-6 text-center">
              <p className="text-xl font-bold text-gray-900 dark:text-white">Thank you!</p>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">Your answers help us build GRID for the people who make music happen.</p>
              {finished.rewarded > 0 && <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 mt-3">{finished.rewarded} days of GRID Pro have been added to your account.</p>}
              <button type="button" onClick={onClose} className="mt-5 px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Close</button>
            </div>
          ) : (
            <>
              <QuestionView q={q} value={value} set={set} optClass={opt} />
              {error && <p role="alert" className="text-sm text-red-600 mt-3">{error}</p>}
              <div className="mt-5 flex items-center justify-between gap-2">
                <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} className="px-4 py-2 rounded-full text-sm font-semibold text-gray-600 dark:text-gray-400 disabled:opacity-0">Back</button>
                <div className="flex gap-2">
                  {!q.required && !answered && !last && <button type="button" onClick={() => setStep((s) => s + 1)} className="px-4 py-2 rounded-full text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-emerald-700">Skip</button>}
                  {last ? (
                    <button type="button" onClick={submit} disabled={busy || (q.required && !answered)} className="px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">{busy ? "Sending…" : "Send answers"}</button>
                  ) : (
                    <button type="button" onClick={() => setStep((s) => s + 1)} disabled={q.required && !answered} className="px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">Next</button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function QuestionView({ q, value, set, optClass }: { q: Question; value: Answers[string] | undefined; set: (v: Answers[string]) => void; optClass: (on: boolean) => string }) {
  return (
    <fieldset className="mt-3">
      <legend className="text-lg font-bold text-gray-900 dark:text-white">{q.label}</legend>
      {q.type === "single" && (
        <div className="mt-4 grid gap-2">
          {q.options.map((o) => <button key={o} type="button" aria-pressed={value === o} onClick={() => set(o)} className={optClass(value === o)}>{o}</button>)}
        </div>
      )}
      {q.type === "multi" && (
        <div className="mt-4 grid gap-2">
          {q.options.map((o) => {
            const list = Array.isArray(value) ? value : [];
            const on = list.includes(o);
            const full = !!q.max && list.length >= q.max && !on;
            return <button key={o} type="button" aria-pressed={on} disabled={full} onClick={() => set(on ? list.filter((x) => x !== o) : [...list, o])} className={`${optClass(on)} disabled:opacity-40`}>{o}</button>;
          })}
        </div>
      )}
      {q.type === "scale" && (
        <div className="mt-4">
          <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5">
            {Array.from({ length: q.max - q.min + 1 }, (_, i) => q.min + i).map((n) => (
              <button key={n} type="button" aria-pressed={value === n} onClick={() => set(n)} className={`h-10 rounded-lg border text-sm font-bold tabular-nums ${value === n ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`}>{n}</button>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-gray-500"><span>{q.minLabel}</span><span>{q.maxLabel}</span></div>
        </div>
      )}
      {q.type === "text" && (
        <>
          <label htmlFor={`sq-${q.id}`} className="sr-only">{q.label}</label>
          <textarea id={`sq-${q.id}`} rows={4} maxLength={q.maxLength ?? 1000} placeholder={q.placeholder} value={typeof value === "string" ? value : ""} onChange={(e) => set(e.target.value)} className="mt-4 w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 px-3 py-2 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500" />
        </>
      )}
    </fieldset>
  );
}
