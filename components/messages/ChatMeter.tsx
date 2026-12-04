"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { meter } from "@/lib/messages/commerce";

/** "New chats this week: 3 of 5 used" at the bottom of the inbox (hidden for unlimited plans). */
export default function ChatMeter() {
  const [a, setA] = useState<{ used: number; limit: number | null; tier: string } | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/messages/allowance", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setA(d?.allowance ?? null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (!a || a.limit === null) return null;
  const m = meter({ used: a.used, limit: a.limit, tier: a.tier });
  if (!m) return null;
  return (
    <div className="m-3 rounded-xl border border-gray-200 dark:border-zinc-800 p-3" data-testid="chat-meter">
      <div className="flex items-center justify-between text-xs">
        <b className="text-gray-900 dark:text-white">New chats this week</b>
        <span className="text-gray-500">{m.label}</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-gray-100 dark:bg-zinc-800 overflow-hidden" role="progressbar" aria-label="New chats used this week" aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.pct}>
        <div className={`h-full ${m.full ? "bg-amber-500" : "bg-emerald-600"}`} style={{ width: `${m.pct}%` }} />
      </div>
      <p className="mt-2 text-xs text-gray-600 dark:text-gray-400">
        Replies are always free.{" "}
        <Link href="/pro" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">{a.tier === "free" ? "Go Pro" : "Go Premium"}</Link>{" "}
        {a.tier === "free" ? "for 30 a week, or Premium for unlimited." : "for unlimited new chats."}
      </p>
    </div>
  );
}

/** Shown instead of an error when the weekly limit is reached. */
export function UpgradeCard({ tier }: { tier: string }) {
  return (
    <div role="alert" className="mt-3 rounded-2xl border border-gray-200 dark:border-zinc-800 p-4" data-testid="upgrade-card">
      <p className="font-bold text-gray-900 dark:text-white">You&apos;ve used your {tier === "free" ? "free " : ""}new chats for this week</p>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Replies are always free. To start more conversations:</p>
      <div className="mt-3 space-y-2 text-sm">
        {tier === "free" && (
          <Link href="/pro" className="flex items-center justify-between rounded-xl border-2 border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 p-3 hover:bg-emerald-100">
            <span><b>GRID Pro</b> · 30 new chats a week</span><b className="text-emerald-700 dark:text-emerald-400">See Pro</b>
          </Link>
        )}
        <Link href="/pro" className="flex items-center justify-between rounded-xl border border-gray-200 dark:border-zinc-700 p-3 hover:border-emerald-500">
          <span><b>Premium</b> · unlimited messaging</span><b>See plans</b>
        </Link>
        <Link href="/submit" className="flex items-center justify-between rounded-xl border border-gray-200 dark:border-zinc-700 p-3 hover:border-emerald-500">
          <span><b>Pitch your track</b> · reply guaranteed</span><b>from £1.99</b>
        </Link>
      </div>
    </div>
  );
}
