"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Flag, PenLine, Trash2 } from "lucide-react";
import { WALL_MAX } from "@/lib/profile/space-core";
import { REPORT_REASONS } from "@/lib/reports/catalog";

type Post = { id: string; body: string; createdAt: string; author: { id: string; name: string; username: string | null; avatar: string | null }; mine: boolean };

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

function Report({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [err, setErr] = useState("");
  async function send() {
    setState("sending"); setErr("");
    const r = await fetch(`/api/profile/wall/${id}/report`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) }).catch(() => null);
    if (r?.ok) return setState("sent");
    setState("idle"); setErr((await r?.json().catch(() => ({})))?.error || "Couldn't send. Try again.");
  }
  if (state === "sent") return <span className="text-xs text-gray-500" role="status">Reported. Thanks, the GRID team will check it.</span>;
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="text-xs text-gray-500 hover:text-red-600 inline-flex items-center gap-1" data-testid="wall-report"><Flag className="w-3.5 h-3.5" aria-hidden="true" />Report</button>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <select value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs px-2 py-1" aria-label="Why are you reporting this?" data-testid="wall-report-reason">
        <option value="">Why?</option>
        {REPORT_REASONS.filter((r) => !["counterfeit", "copyright"].includes(r.id)).map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
      </select>
      <button type="button" disabled={!reason || state === "sending"} onClick={send} className="text-xs font-bold text-red-600 disabled:opacity-50" data-testid="wall-report-send">Send</button>
      <button type="button" onClick={() => setOpen(false)} className="text-xs text-gray-500">Cancel</button>
      {err && <span role="alert" className="text-xs text-red-600">{err}</span>}
    </span>
  );
}

/** The Wall: short public messages from members. The owner can remove any post and switch the Wall off. */
export default function Wall({ ownerId, first, posts, isOwner, signedIn, canPost, wallOn, loginHref, accent }: { ownerId: string; first: string; posts: Post[]; isOwner: boolean; signedIn: boolean; canPost: boolean; wallOn: boolean; loginHref: string; accent: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [gone, setGone] = useState<string[]>([]);
  async function post() {
    setBusy(true); setErr("");
    const r = await fetch("/api/profile/wall", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ownerId, body }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr(j.error || "Couldn't post. Try again.");
    setBody("");
    router.refresh();
  }
  async function remove(id: string) {
    const r = await fetch(`/api/profile/wall/${id}`, { method: "DELETE" }).catch(() => null);
    if (r?.ok) setGone((g) => [...g, id]);
  }
  const shown = posts.filter((p) => !gone.includes(p.id));
  return (
    <section id="wall" className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5 scroll-mt-20" data-testid="profile-wall">
      <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-2"><PenLine className={`w-5 h-5 ${accent}`} aria-hidden="true" />Wall</h2>
      {!wallOn ? <p className="mt-2 text-sm text-gray-500">{isOwner ? "Your wall is off. Turn it on in Customise my space." : "The wall is off."}</p> : (
        <>
          {canPost ? (
            <div className="mt-3">
              <label htmlFor="wall-body" className="sr-only">Write on {first}&apos;s wall</label>
              <textarea id="wall-body" value={body} maxLength={WALL_MAX} rows={2} onChange={(e) => setBody(e.target.value)} placeholder={isOwner ? "Write something for your visitors…" : `Leave ${first} a message…`} className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm" data-testid="wall-input" />
              <div className="mt-1.5 flex items-center gap-2">
                <span className="text-xs text-gray-500 flex-1">{body.length}/{WALL_MAX} · No links. Be kind.</span>
                <button type="button" onClick={post} disabled={busy || !body.trim()} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-1.5 text-sm disabled:opacity-50" data-testid="wall-post">{busy ? "Posting…" : "Post"}</button>
              </div>
              {err && <p role="alert" className="mt-1 text-sm text-red-600">{err}</p>}
            </div>
          ) : !signedIn && <p className="mt-2 text-sm text-gray-600 dark:text-gray-400"><Link href={loginHref} className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Log in</Link> to write on {first}&apos;s wall.</p>}
          {shown.length === 0 ? <p className="mt-3 text-sm text-gray-500">{isOwner ? "No wall posts yet. Share your profile so fans can say hi." : `Be the first to write on ${first}'s wall.`}</p> : (
            <ul className="mt-3 divide-y divide-gray-100 dark:divide-zinc-800" data-testid="wall-list">{shown.map((p) => (
              <li key={p.id} className="py-3 flex gap-3">
                {p.author.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.author.avatar} alt="" className="h-9 w-9 rounded-full object-cover shrink-0" />
                ) : <span className="h-9 w-9 rounded-full bg-emerald-700 text-white grid place-items-center text-sm font-bold shrink-0" aria-hidden="true">{p.author.name.slice(0, 1).toUpperCase()}</span>}
                <div className="min-w-0 flex-1">
                  <p className="text-sm"><Link href={p.author.username ? `/u/${p.author.username}` : "#"} className="font-bold text-gray-900 dark:text-white hover:underline">{p.author.name}</Link> <span className="text-xs text-gray-500">· {ago(p.createdAt)}</span></p>
                  <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words">{p.body}</p>
                  <div className="mt-1 flex items-center gap-3">
                    {(isOwner || p.mine) && <button type="button" onClick={() => remove(p.id)} className="text-xs text-gray-500 hover:text-red-600 inline-flex items-center gap-1" data-testid="wall-remove"><Trash2 className="w-3.5 h-3.5" aria-hidden="true" />Remove</button>}
                    {signedIn && !p.mine && <Report id={p.id} />}
                  </div>
                </div>
              </li>
            ))}</ul>
          )}
        </>
      )}
    </section>
  );
}
