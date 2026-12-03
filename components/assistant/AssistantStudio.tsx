"use client";

import { useState } from "react";
import Link from "next/link";
import { BriefcaseBusiness, CalendarCheck, Check, Copy, Mail, Megaphone, Rocket, Send, Sparkles, UserPen, X } from "lucide-react";
import { ASSISTANTS, type AssistantId, type Task } from "@/lib/assistants/tasks";
import { updateProfile } from "@/app/profile/actions";

type Draft = { label: string; use_as: "profile_headline" | "profile_bio" | "grid_post" | "message" | "email" | "copy"; subject: string | null; text: string };
type Result = { runId: string; drafts: Draft[]; check_before_sending: string[]; suggested_boost_pounds: number | null; left: number; allowance: number };
type Recipient = { id: string; name: string; username: string } | null;
type Confirm = { i: number; title: string; body: string; detail: string; run: () => Promise<string | null> } | null;

const ICONS: Record<AssistantId, typeof BriefcaseBusiness> = { career: BriefcaseBusiness, booking: CalendarCheck, marketing: Megaphone };
const input = "w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";
const log = (runId: string, action: string, target?: string) => fetch("/api/assistant/actions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ runId, action, target }) }).catch(() => undefined);

export default function AssistantStudio({ left: leftStart, allowance, enabled }: { left: number; allowance: number; enabled: boolean }) {
  const [a, setA] = useState<AssistantId>("career");
  const [task, setTask] = useState<Task>(ASSISTANTS.career.tasks[0]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; upgrade?: string | null } | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [texts, setTexts] = useState<string[]>([]);
  const [recipient, setRecipient] = useState<Recipient>(null);
  const [left, setLeft] = useState(leftStart);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [done, setDone] = useState<Record<number, string>>({});

  const pick = (id: AssistantId) => { setA(id); setTask(ASSISTANTS[id].tasks[0]); setValues({}); setRes(null); setError(null); };
  const pickTask = (t: Task) => { setTask(t); setValues({}); setRes(null); setError(null); };

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null); setRes(null); setDone({}); setRecipient(null);
    const to = task.fields.some((f) => f.kind === "member") ? values.to?.replace(/^@/, "") : "";
    if (to) {
      const r = await fetch(`/api/assistant/member?u=${encodeURIComponent(to)}`).catch(() => null);
      if (!r?.ok) { setBusy(false); return setError({ text: `No GRID member called @${to}. Leave it empty to write an email instead.` }); }
      setRecipient(await r.json());
    }
    const r = await fetch("/api/assistant/draft", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ assistant: a, task: task.id, input: values }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setBusy(false);
    if (!r?.ok) return setError({ text: d?.error || "Something went wrong. Try again.", upgrade: d?.upgrade });
    setRes(d); setTexts(d.drafts.map((x: Draft) => x.text)); setLeft(d.left);
  };

  const copy = async (i: number) => { await navigator.clipboard?.writeText(texts[i]).catch(() => undefined); setDone((x) => ({ ...x, [i]: "Copied" })); log(res!.runId, "copy"); };

  const actionFor = (d: Draft, i: number) => {
    const text = texts[i] ?? d.text;
    const btn = "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold";
    const primary = `${btn} bg-emerald-600 hover:bg-emerald-700 text-white`;
    const out: React.ReactNode[] = [<button key="c" type="button" onClick={() => copy(i)} className={`${btn} border border-gray-300 dark:border-gray-700`}><Copy className="w-3.5 h-3.5" aria-hidden="true" />Copy</button>];
    if (d.use_as === "grid_post") out.unshift(<button key="p" type="button" className={primary} onClick={() => setConfirm({ i, title: "Post this to GRID?", body: text, detail: "It will appear on your profile and in your followers' feeds. You can edit or delete it later.", run: async () => {
      const r = await fetch("/api/posts/create", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: text.slice(0, 2000) }) }).catch(() => null);
      if (!r?.ok) return (await r?.json().catch(() => ({})))?.error || "Couldn't post.";
      log(res!.runId, "post"); return null;
    } })}><Send className="w-3.5 h-3.5" aria-hidden="true" />Post to GRID…</button>);
    if ((d.use_as === "message" || d.use_as === "email") && recipient) out.unshift(<button key="m" type="button" className={primary} onClick={() => setConfirm({ i, title: `Send this to ${recipient.name} (@${recipient.username}) on GRID?`, body: (d.subject ? `${d.subject}\n\n` : "") + text, detail: "It will be sent as a GRID message from you. Check any [placeholders] first.", run: async () => {
      const s = await fetch("/api/messages/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ otherUserId: recipient.id }) }).catch(() => null);
      const sd = await s?.json().catch(() => ({}));
      if (!s?.ok || !sd?.conversationId) return sd?.error || "Couldn't start the conversation.";
      const m = await fetch("/api/messages/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversationId: sd.conversationId, body: ((d.subject ? `${d.subject}\n\n` : "") + text).slice(0, 4000) }) }).catch(() => null);
      if (!m?.ok) return (await m?.json().catch(() => ({})))?.error || "Couldn't send.";
      log(res!.runId, "message", recipient.username); return null;
    } })}><Send className="w-3.5 h-3.5" aria-hidden="true" />Send to @{recipient.username}…</button>);
    if (d.use_as === "email" || (d.use_as === "message" && !recipient)) out.push(<a key="e" href={`mailto:?subject=${encodeURIComponent(d.subject ?? "")}&body=${encodeURIComponent(text)}`} onClick={() => log(res!.runId, "email_app")} className={`${btn} border border-gray-300 dark:border-gray-700`}><Mail className="w-3.5 h-3.5" aria-hidden="true" />Open in my email app</a>);
    if (d.use_as === "profile_headline" || d.use_as === "profile_bio") {
      const field = d.use_as === "profile_headline" ? "headline" : "bio";
      const max = field === "headline" ? 120 : 500;
      out.unshift(text.length > max
        ? <span key="u" className="text-xs text-gray-500">Too long for your profile {field} ({max} characters max). Copy it for your EPK.</span>
        : <button key="u" type="button" className={primary} onClick={() => setConfirm({ i, title: `Use this as your profile ${field}?`, body: text, detail: `It replaces your current ${field}. You can change it any time in Edit profile.`, run: async () => {
          const fd = new FormData(); fd.set(field, text);
          const r = await updateProfile(fd).catch(() => ({ error: "Couldn't save." }));
          if ("error" in r && r.error) return r.error;
          log(res!.runId, "profile", field); return null;
        } })}><UserPen className="w-3.5 h-3.5" aria-hidden="true" />Use on my profile…</button>);
    }
    return out;
  };

  const Icon = ICONS[a];
  return (
    <div className="space-y-4">
      <nav aria-label="Assistants" className="grid sm:grid-cols-3 gap-3">
        {(Object.keys(ASSISTANTS) as AssistantId[]).map((id) => { const I = ICONS[id]; const on = id === a; return (
          <button key={id} type="button" aria-pressed={on} onClick={() => pick(id)} className={`text-left rounded-2xl border p-4 transition-colors ${on ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-emerald-500"}`}>
            <span className="flex items-center gap-2 font-bold text-gray-900 dark:text-white"><I className="w-5 h-5 text-emerald-600" aria-hidden="true" />{ASSISTANTS[id].name}</span>
            <span className="block text-xs text-gray-600 dark:text-gray-400 mt-0.5">{ASSISTANTS[id].tagline}</span>
          </button>
        ); })}
      </nav>

      <section className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5" aria-labelledby="task-h">
        <h2 id="task-h" className="font-bold text-gray-900 dark:text-white flex items-center gap-2"><Icon className="w-5 h-5 text-emerald-600" aria-hidden="true" />What should I draft?</h2>
        <div className="mt-3 grid sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Task">
          {ASSISTANTS[a].tasks.map((t) => <button key={t.id} type="button" role="radio" aria-checked={t.id === task.id} onClick={() => pickTask(t)} className={`text-left rounded-xl border p-3 ${t.id === task.id ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-gray-800 hover:border-emerald-500"}`}><span className="block text-sm font-bold">{t.title}</span><span className="block text-xs text-gray-600 dark:text-gray-400">{t.blurb}</span></button>)}
        </div>
        <form onSubmit={go} className="mt-4 space-y-3">
          {task.fields.map((f) => (
            <label key={f.id} className="block text-sm font-medium">{f.label}{f.required ? " *" : ""}
              {f.kind === "textarea" ? <textarea rows={3} maxLength={f.max} required={f.required} value={values[f.id] ?? ""} onChange={(e) => setValues({ ...values, [f.id]: e.target.value })} placeholder={f.placeholder} className={`mt-1 ${input}`} />
                : f.kind === "select" ? <select value={values[f.id] ?? ""} onChange={(e) => setValues({ ...values, [f.id]: e.target.value })} className={`mt-1 ${input}`}><option value="">Any</option>{f.options!.map((o) => <option key={o}>{o}</option>)}</select>
                : <input maxLength={f.max} required={f.required} value={values[f.id] ?? ""} onChange={(e) => setValues({ ...values, [f.id]: e.target.value })} placeholder={f.placeholder} className={`mt-1 ${input}`} />}
            </label>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy || !enabled || left <= 0} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"><Sparkles className="w-4 h-4" aria-hidden="true" />{busy ? "Writing…" : "Write my draft"}</button>
            <span className="text-xs text-gray-500" aria-live="polite">{enabled ? `${left} of ${allowance} drafts left today` : "The AI assistants are being switched on."}</span>
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error.text} {error.upgrade && <Link href={error.upgrade} className="underline font-semibold">See plans</Link>}</p>}
        </form>
      </section>

      {res && (
        <section aria-labelledby="out-h" className="space-y-3">
          <h2 id="out-h" className="font-bold text-gray-900 dark:text-white">Your drafts <span className="text-xs font-normal text-gray-500">Edit anything before you use it. Nothing is sent until you confirm.</span></h2>
          {res.check_before_sending.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-200"><p className="font-bold">Check before you send</p><ul className="list-disc pl-5">{res.check_before_sending.map((c) => <li key={c}>{c}</li>)}</ul></div>
          )}
          {res.drafts.map((d, i) => (
            <article key={i} className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
              <p className="text-sm font-bold text-gray-900 dark:text-white">{d.label}</p>
              {d.subject && <p className="text-xs text-gray-600 mt-0.5">Subject: <span className="font-semibold">{d.subject}</span></p>}
              <label className="block mt-2"><span className="sr-only">{d.label}</span><textarea rows={Math.min(16, Math.max(3, (texts[i] ?? "").split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 100)), 0) + 1))} value={texts[i] ?? ""} onChange={(e) => setTexts((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))} className={input} /></label>
              <p className="mt-1 text-[11px] text-gray-500 tabular-nums">{(texts[i] ?? "").length} characters</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">{actionFor(d, i)}{done[i] && <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700"><Check className="w-3.5 h-3.5" aria-hidden="true" />{done[i]}</span>}</div>
            </article>
          ))}
          {res.suggested_boost_pounds ? (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 text-sm flex flex-wrap items-center gap-3">
              <Rocket className="w-5 h-5 text-emerald-600" aria-hidden="true" />
              <p className="flex-1">Suggested GRID Boost: <b>£{res.suggested_boost_pounds}</b>. The assistant never spends money. Review it and pay yourself if you want it.</p>
              <Link href="/boost" onClick={() => log(res.runId, "boost_review", String(res.suggested_boost_pounds))} className="px-3 py-1.5 rounded-lg text-xs font-bold border border-emerald-600 text-emerald-700">Review on Boost</Link>
            </div>
          ) : null}
        </section>
      )}

      {confirm && <ConfirmDialog c={confirm} onClose={(msg) => { if (msg) setDone((x) => ({ ...x, [confirm.i]: msg })); setConfirm(null); }} />}
    </div>
  );
}

function ConfirmDialog({ c, onClose }: { c: NonNullable<Confirm>; onClose: (done?: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const yes = async () => { setBusy(true); setError(""); const e = await c.run(); setBusy(false); if (e) return setError(e); onClose("Done"); };
  return (
    <div className="fixed inset-0 z-[80] bg-black/50 grid place-items-center p-4" onClick={() => onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="cf-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 shadow-xl p-6">
        <div className="flex items-start justify-between gap-3"><h2 id="cf-title" className="text-lg font-bold text-gray-900 dark:text-white">{c.title}</h2><button type="button" onClick={() => onClose()} aria-label="Close" className="text-gray-400"><X className="w-5 h-5" /></button></div>
        <pre className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-gray-50 dark:bg-zinc-950 p-3 text-sm font-sans text-gray-800 dark:text-gray-200">{c.body}</pre>
        <p className="mt-2 text-xs text-gray-600 dark:text-gray-400">{c.detail}</p>
        {/\[[^\]]+\]/.test(c.body) && <p className="mt-2 text-xs font-bold text-amber-700">This still has [placeholders] in it. Fill them in first.</p>}
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => onClose()} className="flex-1 py-2.5 rounded-lg text-sm font-bold border border-gray-300 dark:border-zinc-700">Not now</button>
          <button type="button" onClick={yes} disabled={busy} className="flex-1 py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60">{busy ? "Working…" : "Yes, do it"}</button>
        </div>
      </div>
    </div>
  );
}
