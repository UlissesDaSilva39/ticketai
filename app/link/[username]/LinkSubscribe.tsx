"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

/** "Get new music first": a fan leaves their email for this artist. */
export default function LinkSubscribe({ username, name }: { username: string; name: string }) {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  const started = useRef(0);
  useEffect(() => {
    started.current = Date.now();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("busy");
    setError("");
    const res = await fetch(`/api/link/${encodeURIComponent(username)}/subscribe`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, consent, website, startedAt: started.current }) }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (!res?.ok) {
      setState("idle");
      return setError(data?.error || "That didn't work. Please try again.");
    }
    setState("done");
  };

  if (state === "done")
    return <p className="rounded-2xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 text-sm font-semibold p-4 text-center" role="status">You&apos;re on the list ✓ {name} will let you know about new music and shows.</p>;

  return (
    <form onSubmit={submit} className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-4">
      <p className="text-sm font-bold text-gray-900 dark:text-white">Get new music and shows first</p>
      <div className="mt-2 flex gap-2">
        <label className="flex-1 min-w-0">
          <span className="sr-only">Your email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" placeholder="Your email" className="w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </label>
        <button type="submit" disabled={state === "busy" || !consent} className="px-4 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50">Join</button>
      </div>
      <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden="true" name="website" />
      <label className="mt-2 flex items-start gap-2 text-[11px] text-gray-500">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 w-3.5 h-3.5 accent-emerald-600" />
        <span>I agree that {name} and GRID can email me about {name}&apos;s music and shows. I can unsubscribe any time. <Link href="/privacy#link" className="underline">Privacy</Link></span>
      </label>
      {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
    </form>
  );
}
