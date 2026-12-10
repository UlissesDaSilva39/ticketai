"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, MessageSquareReply, ThumbsUp } from "lucide-react";
import ReportButton from "@/components/privacy/ReportButton";
import { KIND_LABEL, ago } from "@/lib/reviews/core";
import type { ShownReview } from "@/lib/reviews/server";
import Stars from "./Stars";

/** A list of reviews with Helpful, Report and (for the person reviewed) a public reply. */
export default function ReviewList({ reviews, ownerName, signedIn }: { reviews: ShownReview[]; ownerName: string; signedIn: boolean }) {
  const [list, setList] = useState(reviews);
  const [replying, setReplying] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function helpful(r: ShownReview) {
    if (!signedIn) { window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`; return; }
    const res = await fetch(`/api/reviews/${r.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "helpful" }) }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (res?.ok) setList((xs) => xs.map((x) => (x.id === r.id ? { ...x, helpful: d.helpful, votedHelpful: d.voted } : x)));
  }
  async function reply(r: ShownReview) {
    setErr(null);
    const res = await fetch(`/api/reviews/${r.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "reply", body: text }) }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (!res?.ok) return setErr(d?.error || "Couldn't post your reply.");
    setList((xs) => xs.map((x) => (x.id === r.id ? { ...x, reply: text.trim() } : x)));
    setReplying(null);
    setText("");
  }

  if (!list.length) return <p className="text-sm text-gray-500">No reviews yet.</p>;
  return (
    <ul className="divide-y divide-gray-100 dark:divide-zinc-800" data-testid="review-list">
      {list.map((r) => (
        <li key={r.id} className="py-4 first:pt-0">
          <p className="text-sm flex flex-wrap items-center gap-x-2 gap-y-1">
            <Stars n={r.rating} />
            <b className="text-gray-900 dark:text-white">{r.reviewerName}</b>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400"><BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />Verified purchase</span>
            <span className="text-xs text-gray-500">{r.itemTitle} · {KIND_LABEL[r.kind]} · {ago(r.createdAt)}</span>
            {r.refunded && <span className="text-[11px] font-bold rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 px-2 py-0.5">Refunded by GRID</span>}
          </p>
          {r.tags.length > 0 && <p className="mt-1 flex flex-wrap gap-1">{r.tags.map((t) => <span key={t} className="rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-bold">{t}</span>)}</p>}
          {r.body && <p className="mt-1 text-sm text-gray-800 dark:text-gray-200 whitespace-pre-line">{r.body}</p>}
          {r.reply && <p className="mt-2 ml-4 border-l-2 border-emerald-200 dark:border-emerald-800 pl-3 text-sm text-gray-700 dark:text-gray-300"><b className="text-xs text-gray-500 block">Reply from {ownerName}</b>{r.reply}</p>}
          {r.canReply && !r.reply && replying !== r.id && <button type="button" onClick={() => { setReplying(r.id); setText(""); }} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400"><MessageSquareReply className="w-3.5 h-3.5" aria-hidden="true" />Reply publicly</button>}
          {replying === r.id && (
            <div className="mt-2 ml-4 border-l-2 border-emerald-200 pl-3 space-y-2">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000} aria-label="Your public reply" className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm" />
              <div className="flex gap-2"><button type="button" onClick={() => reply(r)} className="rounded-full bg-emerald-600 text-white text-sm font-bold px-4 py-1.5">Post reply</button><button type="button" onClick={() => setReplying(null)} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-1.5">Cancel</button></div>
              {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
            </div>
          )}
          {r.source === "grid" && (
            <p className="mt-2 flex items-center gap-4 text-xs text-gray-500">
              {!r.mine && <button type="button" onClick={() => helpful(r)} aria-pressed={r.votedHelpful} className={`inline-flex items-center gap-1 ${r.votedHelpful ? "text-emerald-700 font-bold" : ""}`}><ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />Helpful{r.helpful ? ` (${r.helpful})` : ""}</button>}
              {r.mine && r.canEdit && <Link href="/reviews/mine?tab=written" className="font-bold text-emerald-700">Edit</Link>}
              {!r.mine && signedIn && <ReportButton targetType="review" targetId={r.id} what="this review" className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-red-600" />}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
