"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Crown, Headphones, Mic2, Radio, Rocket } from "lucide-react";
import { useProStatus, PRO_LIMITS } from "@/lib/hooks/useProStatus";
import { LOOKING_ROLES } from "@/lib/posts/kinds";
import { initials } from "@/lib/display";
import { gbp } from "@/lib/posts/shop";

type Wanted = { id: string; authorId: string; name: string; username: string | null; avatar: string | null; roles: string[]; text: string; details: string; at: string };
type HeardSession = { id: string; title: string; host: string; live: boolean; when: string; slotPence: number | null; anr: boolean };
export type JobsExtrasData = { wanted: Wanted[]; sessions: HeardSession[] };

const box = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const roleLabel = (id: string) => LOOKING_ROLES.find((r) => r.id === id)?.label ?? id;
const ago = (iso: string) => { const h = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 36e5)); return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`; };

export function useJobsExtras() {
  const [d, setD] = useState<JobsExtrasData | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/jobs/extras", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((x) => live && x && setD(x)).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return d;
}

/** Left column: free applications left this week, with the Pro upgrade. */
export function ApplicationsCard() {
  const { isPro, hydrated, applicationsThisWeek } = useProStatus();
  if (!hydrated) return null;
  const total = PRO_LIMITS.freeApplicationsPerWeek;
  const left = Math.max(0, total - applicationsThisWeek);
  return (
    <div className={`${box} p-4`} data-testid="applications-card">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Your applications</p>
      {isPro ? (
        <p className="mt-2 text-sm text-gray-800 dark:text-gray-200"><b>Unlimited</b> applications with Pro. {applicationsThisWeek > 0 && `${applicationsThisWeek} sent this week.`}</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-gray-800 dark:text-gray-200"><b>{left} of {total}</b> free applications left this week</p>
          <div className="mt-2 h-2 rounded-full bg-gray-100 dark:bg-zinc-800" aria-hidden="true"><div className={`h-2 rounded-full ${left === 0 ? "bg-red-500" : left === 1 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${(left / total) * 100}%` }} /></div>
          <Link href="/pro" data-cta="jobs-applications-pro" className="mt-3 flex items-center justify-center gap-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-1.5"><Crown className="w-4 h-4" aria-hidden="true" />Unlimited with Pro</Link>
        </>
      )}
      <Link href="/messages" className="mt-2 block text-center text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See my applications →</Link>
    </div>
  );
}

/** "Looking for…" posts from the feed, with a one-tap "I'm interested" chat. */
export function WantedSection({ d }: { d: JobsExtrasData }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  if (!d.wanted.length) return null;
  async function interested(w: Wanted) {
    setBusy(w.id); setErr("");
    const r = await fetch("/api/messages/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ otherUserId: w.authorId }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(null);
    if (r?.ok && j.conversationId) {
      const what = w.roles.length ? w.roles.map(roleLabel).join(" / ").toLowerCase() : "help";
      router.push(`/messages/${j.conversationId}?draft=${encodeURIComponent(`Hi ${w.name}, I saw your post looking for a ${what} on GRID. I'm interested!`)}`);
    } else setErr(j.error || "Couldn't start the chat.");
  }
  return (
    <section className={`${box} p-4`} data-testid="jobs-wanted">
      <div className="flex items-center justify-between"><h2 className="font-bold text-gray-900 dark:text-white">&ldquo;Looking for…&rdquo; on the GRID feed</h2><Link href="/home" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See the feed</Link></div>
      <p className="text-xs text-gray-500">People asking for help in their posts right now.</p>
      <ul>
        {d.wanted.map((w) => (
          <li key={w.id} className="mt-3 flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-xl border border-gray-100 dark:border-zinc-800 p-3">
            <Link href={w.username ? `/u/${w.username}` : `/post/${w.id}`} className="shrink-0">
              {w.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={w.avatar} alt="" className="w-10 h-10 rounded-full object-cover" />
              ) : <span className="w-10 h-10 rounded-full bg-emerald-700 text-white grid place-items-center text-xs font-bold">{initials(w.name)}</span>}
            </Link>
            <span className="flex-1 min-w-0 text-sm">
              <Link href={`/post/${w.id}`} className="block font-bold text-gray-900 dark:text-white hover:underline truncate">Looking for {w.roles.length ? w.roles.map(roleLabel).join(", ").toLowerCase() : "help"}</Link>
              <span className="block text-xs text-gray-500 truncate">{[w.name, w.details || w.text, ago(w.at)].filter(Boolean).join(" · ")}</span>
            </span>
            <button type="button" onClick={() => interested(w)} disabled={!!busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 disabled:opacity-60">{busy === w.id ? "…" : "I'm interested"}</button>
          </li>
        ))}
      </ul>
      {err && <p role="alert" className="mt-2 text-xs text-red-600">{err} <Link href="/pro" className="underline">See plans</Link></p>}
    </section>
  );
}

/** A&R sessions with paid slots, plus Pitch your track. */
export function GetHeardSection({ d }: { d: JobsExtrasData }) {
  return (
    <section className={`${box} p-4`} data-testid="jobs-heard">
      <h2 className="font-bold text-gray-900 dark:text-white">Get your music in front of the industry</h2>
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {d.sessions.map((s) => (
          <div key={s.id} className="rounded-xl border border-gray-200 dark:border-zinc-800 overflow-hidden flex flex-col">
            <div className={`h-12 p-2 ${s.live ? "bg-gradient-to-br from-red-500 to-rose-800" : "bg-gradient-to-br from-emerald-600 to-zinc-900"}`}><span className={`text-[10px] font-bold rounded px-1.5 py-0.5 ${s.live ? "bg-white text-red-600" : "bg-black/40 text-white"}`}>{s.live ? "● LIVE" : s.when}</span></div>
            <div className="p-3 flex flex-1 flex-col">
              <b className="text-sm flex items-center gap-1 text-gray-900 dark:text-white"><Radio className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" /><span className="line-clamp-1">{s.title}</span></b>
              <p className="text-xs text-gray-500">{s.host}{s.anr ? " plays artists' tracks live" : ""}{s.slotPence ? ` · A&R slot ${gbp(s.slotPence)}` : ""}</p>
              <Link href={`/live/${s.id}`} className="mt-auto pt-2"><span className="block text-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1">{s.slotPence ? "Book a slot" : s.live ? "Join now" : "See session"}</span></Link>
            </div>
          </div>
        ))}
        <div className="rounded-xl border border-gray-200 dark:border-zinc-800 p-3 flex flex-col">
          <Mic2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
          <b className="block mt-1 text-sm text-gray-900 dark:text-white">Pitch your track</b>
          <p className="text-xs text-gray-500">Send your demo to curators, A&amp;R and labels on GRID and get a reply.</p>
          <Link href="/submit" data-cta="jobs-pitch" className="mt-auto pt-2"><span className="block text-center rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold py-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">Pitch a track</span></Link>
        </div>
        {d.sessions.length === 0 && (
          <div className="rounded-xl border border-gray-200 dark:border-zinc-800 p-3 flex flex-col">
            <Radio className="w-5 h-5 text-red-600" aria-hidden="true" />
            <b className="block mt-1 text-sm text-gray-900 dark:text-white">A&amp;R listening Sessions</b>
            <p className="text-xs text-gray-500">Industry hosts play artists&apos; tracks live and give feedback. Book a slot when one is on.</p>
            <Link href="/sessions?format=anr" className="mt-auto pt-2"><span className="block text-center rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold py-1">See Sessions</span></Link>
          </div>
        )}
      </div>
    </section>
  );
}

/** Offer a service / boost profile: get booked without applying. */
export function WorkComesCard() {
  return (
    <section className="rounded-xl p-4 bg-gradient-to-r from-emerald-50 to-white dark:from-emerald-900/20 dark:to-zinc-900 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center gap-4" data-testid="jobs-services">
      <span className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/40 grid place-items-center shrink-0"><Headphones className="w-6 h-6 text-emerald-700" aria-hidden="true" /></span>
      <span className="flex-1 min-w-[14rem] text-sm"><b className="block text-gray-900 dark:text-white">Let the work come to you</b><span className="text-gray-600 dark:text-gray-400">Offer a service (mixing, DJ sets, vocals) and people can book you directly. Payment is held safely until you deliver.</span></span>
      <span className="flex flex-col gap-1.5">
        <Link href="/services/new" data-cta="jobs-create-service" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 text-center">Create a service</Link>
        <Link href="/boost" data-cta="jobs-boost-profile" className="rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-3 py-1.5 inline-flex items-center justify-center gap-1"><Rocket className="w-3.5 h-3.5" aria-hidden="true" />Boost my profile</Link>
      </span>
    </section>
  );
}
