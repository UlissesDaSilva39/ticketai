import Link from "next/link";
import { BadgeCheck, CalendarDays, Check, Crown, Download, ExternalLink, Eye, Headphones, Radio, ShieldCheck, Stamp } from "lucide-react";
import type { Epk } from "@/lib/epk/server";
import { PlayCover } from "@/components/remix/bits";
import { BoostButton, MessageButton, PressEditor, ShareButtons } from "./Actions";

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const label = "text-xs font-bold uppercase tracking-wider text-gray-500";
const h2 = "font-bold text-gray-900 dark:text-white flex items-center gap-2";
const gbp = (n: number) => `£${(n / 100).toLocaleString("en-GB", { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** The EPK, for the artist (owner panel on the right) or anyone they share it with. */
export default function EpkView({ e, signedIn }: { e: Epk; signedIn: boolean }) {
  const o = e.owner;
  const book = e.services.find((s) => s.fromPence === e.fromPence) ?? e.services[0];
  const stats = [
    { v: e.stats.followers.toLocaleString("en-GB"), l: "followers" },
    e.stats.gigs ? { v: String(e.stats.gigs), l: "gigs booked on GRID" } : null,
    e.stats.rating ? { v: `${e.stats.rating.toFixed(1)} ★`, l: `(${e.stats.reviews} review${e.stats.reviews === 1 ? "" : "s"})` } : null,
    e.stats.licences ? { v: String(e.stats.licences), l: "licences sold" } : null,
    e.stats.remixes ? { v: String(e.stats.remixes), l: "official remixes" } : null,
  ].filter(Boolean) as { v: string; l: string }[];

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
      <main className={`col-span-12 ${o ? "lg:col-span-8" : "lg:col-span-8"} space-y-4 min-w-0`}>
        <section className={`${card} overflow-hidden`} data-testid="epk-hero">
          {e.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={e.cover} alt="" className="h-36 w-full object-cover" />
          ) : <div className="h-36 bg-gradient-to-r from-zinc-900 via-emerald-900 to-emerald-600" />}
          <div className="px-5 sm:px-6 pb-6 -mt-14">
            {e.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={e.avatar} alt={e.name} className="h-28 w-28 rounded-2xl object-cover ring-4 ring-white dark:ring-zinc-900 bg-white" />
            ) : <div className="grid h-28 w-28 place-items-center rounded-2xl bg-emerald-800 text-4xl font-bold text-white ring-4 ring-white dark:ring-zinc-900">{e.name.slice(0, 1).toUpperCase()}</div>}
            <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-2 break-words">{e.name}{e.pro && <BadgeCheck className="w-6 h-6 text-emerald-600 shrink-0" aria-label="GRID Pro member" />}</h1>
                {e.headline && <p className="text-sm text-gray-600 dark:text-gray-400">{e.headline}</p>}
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm" data-testid="epk-stats">{stats.map((s) => <span key={s.l}><b className="text-gray-900 dark:text-white">{s.v}</b> <span className="text-gray-500">{s.l}</span></span>)}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                {o ? <Link href="/profile/edit" className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-4 py-2 text-sm">Edit profile</Link>
                  : book ? <Link href={`/services/${book.id}`} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 text-sm inline-flex items-center gap-1" data-testid="epk-book"><CalendarDays className="w-4 h-4" aria-hidden="true" />Book {e.name.split(" ")[0]}{e.fromPence ? ` · from ${gbp(e.fromPence)}` : ""}</Link> : null}
                {!o && <MessageButton userId={e.id} name={e.name} username={e.username} signedIn={signedIn} />}
                <a href={`/api/epk/${e.username}/pdf`} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-3 py-2 text-sm inline-flex items-center gap-1 text-gray-800 dark:text-gray-200" data-testid="epk-pdf"><Download className="w-4 h-4" aria-hidden="true" />Press kit PDF</a>
              </div>
            </div>
            {e.bio ? <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-gray-700 dark:text-gray-300">{e.bio}</p> : o && <p className="mt-4 text-sm text-gray-500">No bio yet. <Link href="/profile/edit" className="text-emerald-700 font-semibold">Add one</Link>: it&apos;s the first thing promoters read.</p>}
            {e.links.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{e.links.map((l) => <a key={l.key} href={l.href} target="_blank" rel="noopener noreferrer nofollow" className="rounded-full bg-gray-100 dark:bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-zinc-700">{l.label} ↗</a>)}</div>}
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className={`${card} p-5`} data-testid="epk-listen">
            <h2 className={h2}><Headphones className="w-5 h-5 text-emerald-600" aria-hidden="true" />Listen</h2>
            {e.tracks.length === 0 ? <p className="mt-2 text-sm text-gray-500">{o ? <>No tracks yet. Share one with <b>Audio</b> in the post box on <Link href="/home" className="text-emerald-700 underline">Home</Link>.</> : "No tracks yet."}</p> : e.tracks.slice(0, 6).map((t) => (
              <div key={`${t.kind}-${t.id}`} className="mt-3 flex items-center gap-3">
                <PlayCover id={t.id} url={t.audio} label={t.title} size="w-10 h-10" />
                <span className="flex-1 min-w-0 text-sm"><b className="block truncate text-gray-900 dark:text-white">{t.title}</b>{t.note && <span className="text-xs text-gray-500">{t.note}</span>}</span>
                {t.action && t.href && <Link href={t.href} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">{t.action}</Link>}
              </div>
            ))}
          </section>

          <section className={`${card} p-5`} data-testid="epk-book-card">
            <h2 className={h2}><CalendarDays className="w-5 h-5 text-emerald-600" aria-hidden="true" />Book {o ? "me" : e.name.split(" ")[0]}</h2>
            {e.services.length === 0 ? <p className="mt-2 text-sm text-gray-500">{o ? <>Add a service with a price so promoters can book you in one tap. <Link href="/services/new" className="text-emerald-700 font-semibold">Create a service</Link></> : "Not taking bookings on GRID yet. Send a message to ask."}</p> : (
              <>
                {e.services.map((s) => <Link key={s.id} href={`/services/${s.id}`} className="mt-3 flex items-center justify-between gap-2 text-sm border border-gray-100 dark:border-zinc-800 rounded-lg p-2.5 hover:bg-gray-50 dark:hover:bg-zinc-800"><span className="truncate">{s.title}{s.rating ? <span className="text-xs text-gray-500"> · {s.rating.toFixed(1)} ★</span> : null}</span><b className="text-gray-900 dark:text-white whitespace-nowrap">{s.fromPence ? `from ${gbp(s.fromPence)}` : "Ask"}</b></Link>)}
                <p className="mt-3 text-xs text-gray-500 flex items-center gap-1"><ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />Payment held by GRID until the gig is done</p>
              </>
            )}
          </section>

          <section className={`${card} p-5`} data-testid="epk-upcoming">
            <h2 className={h2}><Radio className="w-5 h-5 text-emerald-600" aria-hidden="true" />Upcoming gigs &amp; sessions</h2>
            {e.upcoming.length === 0 ? <p className="mt-2 text-sm text-gray-500">{o ? <>Nothing coming up. <Link href="/organizer/events/new" className="text-emerald-700 font-semibold">Add a gig</Link> or <Link href="/sessions/new" className="text-emerald-700 font-semibold">host a Session</Link>.</> : "No upcoming dates."}</p> : (
              <ul className="mt-3 space-y-2 text-sm">{e.upcoming.map((u) => <li key={u.id}><b className="text-gray-900 dark:text-white">{when(u.when)}</b> · {u.title}{u.where ? <span className="text-gray-500"> · {u.where}</span> : null} <Link href={u.href} className="text-emerald-700 dark:text-emerald-400 font-bold">{u.kind === "event" ? "Tickets" : "Join"}</Link></li>)}</ul>
            )}
          </section>

          <section className={`${card} p-5`} data-testid="epk-press">
            <h2 className={h2}><Stamp className="w-5 h-5 text-emerald-600" aria-hidden="true" />Press &amp; highlights</h2>
            {e.press.highlights.length === 0 && e.press.photos.length === 0 && !e.press.riderUrl ? <p className="mt-2 text-sm text-gray-500">{o ? <>Add press quotes, photos and your tech rider below.</> : "No press added yet."}</p> : (
              <>
                {e.press.highlights.length > 0 && <ul className="mt-3 space-y-1.5 text-sm text-gray-800 dark:text-gray-200">{e.press.highlights.map((h, i) => <li key={i} className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" /><span>{h.url ? <a href={h.url} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">{h.text} <ExternalLink className="w-3 h-3 inline" aria-hidden="true" /></a> : h.text}</span></li>)}</ul>}
                {e.press.photos.length > 0 && <div className="mt-3 grid grid-cols-3 gap-2">{e.press.photos.map((u, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <a key={u + i} href={u} target="_blank" rel="noopener noreferrer nofollow"><img src={u} alt={`Press photo ${i + 1} of ${e.name}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover bg-gray-100" /></a>
                ))}</div>}
                {e.press.riderUrl && <a href={e.press.riderUrl} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400"><Download className="w-4 h-4" aria-hidden="true" />Tech rider</a>}
              </>
            )}
          </section>
        </div>
        {o && <PressEditor initial={e.press} />}
      </main>

      <aside className="col-span-12 lg:col-span-4 space-y-4">
        {o ? (
          <>
            <section className={`${card} p-5`} data-testid="epk-strength">
              <p className={label}>EPK strength</p>
              <div className="mt-2 flex items-center gap-3"><b className="text-3xl text-emerald-700 dark:text-emerald-400">{o.strength}%</b><div className="flex-1 h-2 rounded-full bg-gray-100 dark:bg-zinc-800" role="progressbar" aria-valuenow={o.strength} aria-valuemin={0} aria-valuemax={100} aria-label="EPK strength"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${o.strength}%` }} /></div></div>
              <ul className="mt-3 text-sm space-y-1.5">{o.checks.map((c) => <li key={c.id}>{c.done ? <span className="flex gap-2 text-gray-500"><Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />{c.label}</span> : <Link href={c.href} className="flex gap-2 text-gray-900 dark:text-white hover:text-emerald-700"><span className="w-4 h-4 rounded-full border-2 border-gray-300 shrink-0" aria-hidden="true" />Add: {c.label.toLowerCase()}</Link>}</li>)}</ul>
            </section>
            <section className={`${card} p-5`} data-testid="epk-views">
              <p className={label}>Your EPK, last 30 days</p>
              <div className="mt-2 grid grid-cols-3 text-center gap-2">
                <div><b className="text-xl block text-gray-900 dark:text-white">{o.views30}</b><span className="text-xs text-gray-500">views</span></div>
                <div><b className="text-xl block text-gray-900 dark:text-white">{o.bookers30}</b><span className="text-xs text-gray-500">promoters &amp; venues</span></div>
                <div><b className="text-xl block text-gray-900 dark:text-white">{o.requests30}</b><span className="text-xs text-gray-500">booking requests</span></div>
              </div>
              {o.canSeeViewers ? (o.viewers.length > 0 && <ul className="mt-3 space-y-1 text-sm">{o.viewers.map((v) => <li key={v.id} className="flex items-center gap-2"><Eye className="w-4 h-4 text-emerald-600" aria-hidden="true" /><b className="text-gray-900 dark:text-white">{v.name}</b><span className="text-xs text-gray-500">{v.role}</span></li>)}</ul>)
                : <p className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-200"><Crown className="w-4 h-4 inline" aria-hidden="true" /> <b>See which promoters viewed you</b> with Premium. <Link href="/pro" className="font-bold underline">Try Premium</Link></p>}
            </section>
            <section className={`${card} p-5`}>
              <p className={label}>Get booked more</p>
              <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">Put your profile first in front of promoters, venues and fans across GRID for 7 days.</p>
              <BoostButton userId={e.id} />
            </section>
            <section className={`${card} p-5`}>
              <p className={label}>Share your EPK</p>
              <div className="mt-2"><ShareButtons path={`/epk/${e.username}`} /></div>
              <Link href={`/epk/${e.username}?preview=1`} className="mt-2 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See it as promoters do</Link>
            </section>
          </>
        ) : (
          <>
            <section className={`${card} p-5`}>
              <p className={label}>Booking {e.name.split(" ")[0]}</p>
              <ul className="mt-2 space-y-1.5 text-sm text-gray-700 dark:text-gray-300">
                <li className="flex gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />Pay through GRID: your money is held until the gig is done</li>
                <li className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />Agree the details in chat before you pay</li>
                <li className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />Problems? GRID&apos;s dispute centre steps in</li>
              </ul>
              {book && <Link href={`/services/${book.id}`} className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 inline-flex justify-center text-sm">See prices and book</Link>}
            </section>
            <section className={`${card} p-5`}>
              <p className={label}>Share</p>
              <div className="mt-2"><ShareButtons path={`/epk/${e.username}`} /></div>
            </section>
            {!signedIn && <section className={`${card} p-5`}><p className="font-bold text-gray-900 dark:text-white">Book artists on GRID</p><p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Find DJs, bands and vocalists, compare prices and pay safely.</p><Link href="/signup" className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 inline-flex justify-center text-sm">Join GRID free</Link></section>}
          </>
        )}
      </aside>
    </div>
  );
}
