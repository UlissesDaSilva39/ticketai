"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

// GRID Support views inside Remi: ask the AI, talk to a person, book a call.
// Same panel, colours and buttons as the rest of Remi.

export type SupportMsg = { role: "user" | "assistant"; content: string; sources?: { id: string; title: string; href: string }[]; suggest?: "none" | "person" | "call" };
type Me = { name: string; email: string } | null;

const primary = "px-3.5 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50";
const outline = "px-3.5 py-2 rounded-xl text-sm font-bold border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-50";
const field = "w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const back = "mt-4 text-xs font-semibold text-gray-500 hover:text-emerald-600";
const londonDay = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long" });
const londonTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** Time the form opened, to tell people from bots (set after mount). */
function useStartedAt() {
  const t = useRef(0);
  useEffect(() => {
    t.current = Date.now();
  }, []);
  return t;
}

/** Ask Remi: AI answers from GRID's help and policies, with the pages it used. */
export function ChatView({ msgs, setMsgs, onPerson, onBook, onFollow, onBack }: { msgs: SupportMsg[]; setMsgs: (fn: (m: SupportMsg[]) => SupportMsg[]) => void; onPerson: () => void; onBook: () => void; onFollow: (href: string) => void; onBack: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  // Braces matter: newer browsers return a Promise from scrollIntoView, and an
  // effect must return nothing (or a clean-up function).
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs.length, busy]);

  // A question typed on Remi's home screen arrives as the last message: answer it.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    if (msgs.length && msgs[msgs.length - 1].role === "user") void answer(msgs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function answer(history: SupportMsg[]) {
    setBusy(true);
    const { ok, data } = await post("/api/support/chat", { messages: history.map(({ role, content }) => ({ role, content })) }).catch(() => ({ ok: false, status: 0, data: {} as Record<string, unknown> }));
    setBusy(false);
    setMsgs((m) => [...m, ok ? { role: "assistant", content: String(data.answer), sources: data.sources ?? [], suggest: data.suggest } : { role: "assistant", content: String(data.error || "Sorry, I couldn't answer just now. Please try again, or talk to a person."), suggest: "person" }]);
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    const next: SupportMsg[] = [...msgs, { role: "user", content: q.slice(0, 1500) }];
    setMsgs(() => next);
    setText("");
    void answer(next);
  };

  return (
    <>
      <p className="text-[11px] text-gray-500 rounded-xl bg-gray-50 dark:bg-zinc-800/60 p-2.5">
        Remi is an AI assistant. It answers from GRID&apos;s help pages and policies, and can make mistakes, so check the linked page for anything important. Don&apos;t share passwords or card details.
      </p>
      <ul className="mt-3 space-y-3">
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <li key={i} className="ml-auto max-w-[85%] w-fit rounded-2xl rounded-tr-sm bg-gray-100 dark:bg-zinc-800 text-sm text-gray-900 dark:text-white px-3 py-2 whitespace-pre-line">{m.content}</li>
          ) : (
            <li key={i}>
              <div className="rounded-2xl rounded-tl-sm bg-emerald-50 dark:bg-emerald-900/20 text-gray-800 dark:text-gray-200 text-sm p-3 whitespace-pre-line">{m.content}</div>
              {!!m.sources?.length && (
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500">
                  Source:
                  {m.sources.map((s) => (
                    <button key={s.id} type="button" onClick={() => onFollow(s.href)} className="px-2 py-0.5 rounded-full border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 font-semibold">
                      {s.title}
                    </button>
                  ))}
                </p>
              )}
              {i === msgs.length - 1 && m.suggest && m.suggest !== "none" && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={onPerson} className={m.suggest === "person" ? primary : outline}>Talk to a person</button>
                  <button type="button" onClick={onBook} className={m.suggest === "call" ? primary : outline}>Book a call</button>
                </div>
              )}
            </li>
          )
        )}
        {busy && (
          <li className="w-fit rounded-2xl rounded-tl-sm bg-emerald-50 dark:bg-emerald-900/20 text-sm text-gray-500 px-3 py-2" role="status">
            Remi is typing…
          </li>
        )}
      </ul>
      <div ref={endRef} />
      <form onSubmit={submit} className="mt-4 flex gap-2">
        <label className="flex-1">
          <span className="sr-only">Your question</span>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} placeholder="Ask another question…" className={field} />
        </label>
        <button type="submit" disabled={busy || !text.trim()} className={primary}>Send</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <button type="button" onClick={onPerson} className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Talk to a person</button>
        <button type="button" onClick={onBook} className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Book a call</button>
        <button type="button" onClick={onBack} className="ml-auto font-semibold text-gray-500 hover:text-emerald-600">← Back</button>
      </div>
    </>
  );
}

function Consent({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-400">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 w-4 h-4 accent-emerald-600" />
      <span>
        GRID can use these details to reply to me. See our <Link href="/privacy#support" className="underline hover:text-emerald-700">Privacy Policy</Link>.
      </span>
    </label>
  );
}

function useMe() {
  const [state, setState] = useState<{ me: Me; slots: string[] | null; error: string }>({ me: null, slots: null, error: "" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    fetch("/api/support/slots", { cache: "no-store" })
      .then(async (res) => ({ ok: res.ok, data: await res.json().catch(() => ({})) }))
      .catch(() => ({ ok: false, data: {} as Record<string, unknown> }))
      .then(({ ok, data }) => {
        if (!live) return;
        setState(ok ? { me: (data.me as Me) ?? null, slots: (data.slots as string[]) ?? [], error: "" } : { me: null, slots: [], error: String(data.error || "Booking isn't available right now.") });
      });
    return () => {
      live = false;
    };
  }, [tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

/** Pass a question to the GRID team, with the chat so far. They reply by email. */
export function PersonView({ msgs, onBook, onBack }: { msgs: SupportMsg[]; onBook: (p: { name: string; email: string; topic: string; requestId?: string }) => void; onBack: () => void }) {
  const lastQ = [...msgs].reverse().find((m) => m.role === "user")?.content ?? "";
  const { me } = useMe();
  const started = useStartedAt();
  const [nameIn, setName] = useState<string | null>(null);
  const [emailIn, setEmail] = useState<string | null>(null);
  const name = nameIn ?? me?.name ?? "";
  const email = emailIn ?? me?.email ?? "";
  const [question, setQuestion] = useState(lastQ);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ ref: string; id?: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { ok, data } = await post("/api/support/request", { name, email, question, consent, website, startedAt: started.current, transcript: msgs.map(({ role, content }) => ({ role, content })) }).catch(() => ({ ok: false, status: 0, data: {} as Record<string, unknown> }));
    setBusy(false);
    if (!ok) return setError(String(data.error || "We couldn't send that. Please try again."));
    setDone({ ref: String(data.ref), id: data.id as string | undefined });
  };

  if (done)
    return (
      <>
        <div className="rounded-2xl rounded-tl-sm bg-emerald-50 dark:bg-emerald-900/20 text-gray-800 dark:text-gray-200 text-sm p-3">
          <p className="font-bold">Thanks{name ? `, ${name.split(" ")[0]}` : ""}! Your message is with the GRID team.</p>
          <p className="mt-1">We&apos;ll reply to <strong>{email}</strong>, usually within 2 working days. Your reference is <strong className="font-mono">{done.ref}</strong>.</p>
        </div>
        <p className="mt-4 text-sm text-gray-700 dark:text-gray-300">Easier to talk it through?</p>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => onBook({ name, email, topic: question.slice(0, 200), requestId: done.id })} className={primary}>Book a call</button>
          <button type="button" onClick={onBack} className={outline}>Done</button>
        </div>
      </>
    );

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Talk to a person</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">Send your question to the GRID team. We&apos;ll reply by email, usually within 2 working days{msgs.length ? ", and we'll see your chat with Remi" : ""}.</p>
      </div>
      <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Your name<input required value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" className={`mt-1 ${field}`} /></label>
      <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" className={`mt-1 ${field}`} /></label>
      <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">How can we help?<textarea required value={question} onChange={(e) => setQuestion(e.target.value)} rows={4} maxLength={4000} className={`mt-1 ${field}`} /></label>
      <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden="true" name="website" />
      <Consent checked={consent} onChange={setConsent} />
      <p className="text-[11px] text-gray-500">If anyone is in immediate danger, call 999.</p>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !consent} className={primary}>{busy ? "Sending…" : "Send to the team"}</button>
        <button type="button" onClick={onBack} className={outline}>Back</button>
      </div>
    </form>
  );
}

/** Book a short call with the GRID team in one of the open times (UK time). */
export function BookView({ prefill, onBack }: { prefill: { name?: string; email?: string; topic?: string; requestId?: string }; onBack: () => void }) {
  const { me, slots, error: loadError, reload } = useMe();
  const started = useStartedAt();
  const [slot, setSlot] = useState("");
  const [nameIn, setName] = useState<string | null>(prefill.name || null);
  const [emailIn, setEmail] = useState<string | null>(prefill.email || null);
  const name = nameIn ?? me?.name ?? "";
  const email = emailIn ?? me?.email ?? "";
  const [topic, setTopic] = useState(prefill.topic ?? "");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ startsAt: string; minutes: number; emailed: boolean } | null>(null);
  const [dayIdx, setDayIdx] = useState(0);

  const days = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const s of slots ?? []) map.set(londonDay(s), [...(map.get(londonDay(s)) ?? []), s]);
    return [...map.entries()];
  }, [slots]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot) return setError("Please pick a time.");
    setBusy(true);
    setError("");
    const { ok, data } = await post("/api/support/book", { slot, name, email, topic, consent, website, startedAt: started.current, requestId: prefill.requestId }).catch(() => ({ ok: false, status: 0, data: {} as Record<string, unknown> }));
    setBusy(false);
    if (!ok) {
      setError(String(data.error || "We couldn't book that. Please try again."));
      if (data.code === "slot_taken") {
        setSlot("");
        void reload();
      }
      return;
    }
    setDone({ startsAt: String(data.startsAt), minutes: Number(data.minutes), emailed: !!data.emailed });
  };

  if (done)
    return (
      <>
        <div className="rounded-2xl rounded-tl-sm bg-emerald-50 dark:bg-emerald-900/20 text-gray-800 dark:text-gray-200 text-sm p-3">
          <p className="font-bold">You&apos;re booked in ✓</p>
          <p className="mt-1">
            {done.minutes}-minute call with the GRID team on <strong>{londonDay(done.startsAt)} at {londonTime(done.startsAt)}</strong> (UK time).
          </p>
          <p className="mt-1">{done.emailed ? <>A calendar invite is on its way to <strong>{email}</strong>.</> : <>We&apos;ll email <strong>{email}</strong> to confirm before the call.</>}</p>
        </div>
        <button type="button" onClick={onBack} className={`mt-4 ${primary}`}>Done</button>
      </>
    );

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Book a call</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">A short call with the GRID team. Times are UK time.</p>
      </div>
      {slots === null ? (
        <p className="text-sm text-gray-500" role="status">Loading times…</p>
      ) : days.length === 0 ? (
        <p className="text-sm rounded-xl bg-gray-50 dark:bg-zinc-800 p-3 text-gray-700 dark:text-gray-300">{loadError || "There are no free times in the next two weeks."} You can still send us a message with “Talk to a person”.</p>
      ) : (
        <div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" aria-label="Earlier day" disabled={dayIdx === 0} onClick={() => setDayIdx((i) => i - 1)} className="w-8 h-8 rounded-full border border-gray-300 dark:border-zinc-700 text-gray-600 disabled:opacity-30">‹</button>
            <p className="text-sm font-bold text-gray-900 dark:text-white">{days[Math.min(dayIdx, days.length - 1)][0]}</p>
            <button type="button" aria-label="Later day" disabled={dayIdx >= days.length - 1} onClick={() => setDayIdx((i) => i + 1)} className="w-8 h-8 rounded-full border border-gray-300 dark:border-zinc-700 text-gray-600 disabled:opacity-30">›</button>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2" role="radiogroup" aria-label="Times">
            {days[Math.min(dayIdx, days.length - 1)][1].map((s) => (
              <button key={s} type="button" role="radio" aria-checked={slot === s} onClick={() => setSlot(s)} className={`py-2 rounded-xl text-sm font-bold border ${slot === s ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300 dark:border-zinc-700 text-gray-800 dark:text-gray-200 hover:border-emerald-500"}`}>
                {londonTime(s)}
              </button>
            ))}
          </div>
        </div>
      )}
      {days.length > 0 && (
        <>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Your name<input required value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" className={`mt-1 ${field}`} /></label>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" className={`mt-1 ${field}`} /></label>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">What&apos;s it about?<input required value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={500} className={`mt-1 ${field}`} /></label>
          <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden="true" name="website" />
          <Consent checked={consent} onChange={setConsent} />
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        </>
      )}
      <div className="flex gap-2">
        {days.length > 0 && <button type="submit" disabled={busy || !consent || !slot} className={primary}>{busy ? "Booking…" : "Book this time"}</button>}
        <button type="button" onClick={onBack} className={days.length ? outline : back}>Back</button>
      </div>
    </form>
  );
}
