"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";

type Notice = { id: string; startsAt: string; started: boolean; text: string; yours: string | null; subject: string };

/** Price and fee changes that affect the signed-in member (30 days' notice, 12-month lock). Renders nothing when there are none. */
export default function TermsBanner({ only, className = "" }: { only?: "fees" | "prices"; className?: string }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  useEffect(() => {
    let alive = true;
    fetch("/api/trust/terms", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { notices: [] }))
      .then((d) => alive && setNotices(d.notices ?? []))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const shown = notices.filter((n) => !only || (only === "prices" ? n.subject.endsWith("_price") : n.subject.endsWith("_rate")));
  if (!shown.length) return null;
  return (
    <div className={`space-y-2 ${className}`}>
      {shown.map((n) => (
        <p key={n.id} role="status" className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900 p-3 text-sm text-amber-900 dark:text-amber-200 flex gap-2 text-left">
          <CalendarClock className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            <b>{n.text}</b> {n.yours && <b>{n.yours}</b>}{" "}
            <Link href="/terms#changes" className="underline">
              Read more
            </Link>
          </span>
        </p>
      ))}
    </div>
  );
}
