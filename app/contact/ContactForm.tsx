"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CircleCheck, Send } from "lucide-react";
import { CONTACT_TOPICS, isContactTopic } from "@/lib/contact";

const input = "w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const lbl = "block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5";

export default function ContactForm() {
  const startedAt = useRef<number>(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("");
  // A topic passed in the link (/contact?topic=advertising), e.g. "Report an ad".
  useEffect(() => {
    const t0 = new URLSearchParams(window.location.search).get("topic");
    if (!isContactTopic(t0)) return;
    const t = setTimeout(() => setTopic(t0), 0);
    return () => clearTimeout(t);
  }, []);
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(""); // honeypot: hidden from people
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const mark = () => {
    if (!startedAt.current) startedAt.current = Date.now();
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!consent) return setError("Please tick the box so we can use your details to reply.");
    setBusy(true);
    const r = await fetch("/api/contact", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, email, topic, message, consent, website, startedAt: startedAt.current || Date.now() }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) return setError(d.error || "We couldn't send your message. Please try again.");
    setSent(true);
  }

  if (sent) {
    return (
      <div role="status" className="bg-white dark:bg-zinc-900 rounded-2xl border border-emerald-300 dark:border-emerald-800 p-8 text-center">
        <CircleCheck className="w-12 h-12 text-emerald-600 mx-auto" aria-hidden="true" />
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mt-3">Message sent</h2>
        <p className="text-gray-600 dark:text-gray-400 mt-1">Thanks, {name.split(" ")[0]}. We&apos;ll reply to {email} within 2 working days.</p>
        <Link href="/" className="inline-block mt-5 px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700">Back to GRID</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} onFocus={mark} noValidate className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 sm:p-8 space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="c-name" className={lbl}>Your name *</label>
          <input id="c-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" required className={input} />
        </div>
        <div>
          <label htmlFor="c-email" className={lbl}>Email *</label>
          <input id="c-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" required className={input} />
        </div>
      </div>
      <div>
        <label htmlFor="c-topic" className={lbl}>What&apos;s it about? *</label>
        <select id="c-topic" value={topic} onChange={(e) => setTopic(e.target.value)} required className={input}>
          <option value="">Choose a topic</option>
          {CONTACT_TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="c-msg" className={lbl}>Message *</label>
        <textarea id="c-msg" value={message} onChange={(e) => setMessage(e.target.value)} rows={6} maxLength={5000} required placeholder="How can we help? Include links if it's about a profile, post or payment." className={input} />
        <p className="text-xs text-gray-500 mt-1 text-right">{5000 - message.length} characters left</p>
      </div>
      {/* Honeypot: hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
        <label htmlFor="c-website">Website</label>
        <input id="c-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>
      <label className="flex items-start gap-3 text-sm text-gray-700 dark:text-gray-300">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 w-5 h-5 flex-none accent-emerald-600" />
        <span>
          GRID can use my name and email to reply to this message, as explained in the{" "}
          <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Privacy Policy</Link>. *
        </span>
      </label>
      {error && <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 p-3 text-sm">{error}</p>}
      <button type="submit" disabled={busy || !name || !email || !topic || !message} className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 transition-colors">
        <Send className="w-4 h-4" aria-hidden="true" /> {busy ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
