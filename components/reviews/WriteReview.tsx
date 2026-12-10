"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Star } from "lucide-react";
import { tagsFor, type Direction, type ReviewKind } from "@/lib/reviews/core";

const WORDS = ["", "Poor", "Not great", "OK", "Good", "Excellent"];

export default function WriteReview({ kind, orderId, direction, title, otherName, initial, editing }: {
  kind: ReviewKind; orderId: string; direction: Direction; title: string; otherName: string;
  initial: { rating: number; tags: string[]; body: string }; editing: boolean;
}) {
  const router = useRouter();
  const [rating, setRating] = useState(initial.rating);
  const [hover, setHover] = useState(0);
  const [tags, setTags] = useState<string[]>(initial.tags);
  const [body, setBody] = useState(initial.body);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const first = otherName.split(" ")[0];
  const shown = hover || rating;

  async function submit() {
    setErr(null);
    if (!rating) return setErr("Pick 1 to 5 stars.");
    setBusy(true);
    const r = await fetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ kind, orderId, rating, tags, body }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr(d?.error || "Couldn't save your review. Please try again.");
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-6 text-center max-w-lg" role="status">
        <p className="text-xl font-bold text-gray-900 dark:text-white">Thanks for your review</p>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">It helps everyone on GRID buy and sell with confidence. You can edit it for 48 hours.</p>
        <Link href="/reviews/mine" className="mt-4 inline-block rounded-full bg-emerald-600 text-white font-bold px-5 py-2.5">Anything else to review?</Link>
      </div>
    );
  }
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5 max-w-lg">
      <h1 className="text-xl font-bold text-gray-900 dark:text-white">{direction === "buyer_to_seller" ? `How was ${title} from ${first}?` : `How was ${first} as a buyer?`}</h1>
      <p className="text-sm text-gray-500">{direction === "buyer_to_seller" ? "Your review is public, with your first name." : `${title}. Shown on ${first}'s profile as a buyer rating.`}</p>
      <div className="mt-4 flex items-center gap-1" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i} star${i === 1 ? "" : "s"}`} onClick={() => setRating(i)} onMouseEnter={() => setHover(i)}>
            <Star className={`w-9 h-9 ${i <= shown ? "fill-amber-400 text-amber-400" : "text-gray-300 dark:text-zinc-600"}`} aria-hidden="true" />
          </button>
        ))}
        <span className="ml-2 text-sm font-bold text-gray-700 dark:text-gray-300">{WORDS[shown]}</span>
      </div>
      <p className="mt-4 text-sm font-bold text-gray-900 dark:text-white">What stood out? <span className="font-normal text-gray-500">(optional)</span></p>
      <div className="mt-2 flex flex-wrap gap-2">
        {tagsFor(direction).map((t) => {
          const on = tags.includes(t);
          return <button key={t} type="button" aria-pressed={on} onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${on ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{t}</button>;
        })}
      </div>
      <label className="mt-4 block text-sm font-bold text-gray-900 dark:text-white">Your review {rating > 0 && rating <= 2 ? "" : <span className="font-normal text-gray-500">(optional)</span>}
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={2000} placeholder={direction === "buyer_to_seller" ? "What was it like? Was it as described?" : "How was the buyer to deal with?"} className="mt-1 block w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-normal text-sm text-gray-900 dark:text-white" />
      </label>
      <p className="mt-1 text-xs text-gray-500">Be honest and fair. Reviews are only removed if they&apos;re abusive. {editing ? "You're editing your review." : "You can edit it for 48 hours."}</p>
      {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
      <button type="button" onClick={submit} disabled={busy} className="mt-4 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold px-5 py-2.5 inline-flex items-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}{editing ? "Save changes" : direction === "buyer_to_seller" ? "Post review" : "Rate buyer"}</button>
    </div>
  );
}
