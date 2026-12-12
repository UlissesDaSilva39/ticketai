import Link from "next/link";
import { BadgeCheck, CalendarDays, Check, Crown, Download, ExternalLink, Eye, FileText, Image as ImageIcon, Mail, MapPin, Pencil, Play, QrCode, Quote, ShieldCheck, Stamp, Star } from "lucide-react";
import type { Epk } from "@/lib/epk/server";
import { keyStats } from "@/lib/epk/core";
import { PlayCover } from "@/components/remix/bits";
import { BookBox, BoostButton, CopyLink, MessageButton, PressEditor, ShareButtons } from "./Actions";

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const label = "text-xs font-bold uppercase tracking-wider text-gray-500";
const h2 = "text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2";
const sec = `${card} p-5 sm:p-6 scroll-mt-20`;
const part = "scroll-mt-20 pt-5 first:pt-0";
const btn2 = "rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 font-bold px-4 py-2 text-sm inline-flex items-center gap-1.5 hover:bg-emerald-50 dark:hover:bg-emerald-900/20";
const barBtn = "rounded-full border border-emerald-600 bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 font-bold px-3 py-1.5 text-sm inline-flex items-center gap-1.5 hover:bg-emerald-50";
const dl = "rounded-full border border-gray-300 dark:border-zinc-700 px-4 py-2 text-sm font-bold text-gray-800 dark:text-gray-200 inline-flex items-center gap-1.5 hover:border-emerald-600 hover:text-emerald-700";
const gbp = (n: number) => `£${(n / 100).toLocaleString("en-GB", { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dayMonth = (iso: string) => {
  const d = new Date(iso);
  return { d: d.toLocaleString("en-GB", { timeZone: "Europe/London", day: "2-digit" }), m: d.toLocaleString("en-GB", { timeZone: "Europe/London", month: "short" }).toUpperCase() };
};
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return null; } };
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** Next 4 weeks: free days in green, taken days crossed out. */
function Calendar({ days }: { days: Epk["calendar"] }) {
  if (!days.length) return null;
  const free = days.filter((d) => d.status === "free").length;
  return (
    <div className="mt-4" data-testid="epk-calendar">
      <p className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><CalendarDays className="w-4 h-4 text-emerald-600" aria-hidden="true" />Next 4 weeks <span className="ml-auto text-xs font-semibold text-gray-500">{free} free</span></p>
      <ul className="mt-2 grid grid-cols-7 gap-1" aria-label="Availability for the next 4 weeks">
        {days.map((d, i) => {
          const taken = d.status !== "free";
          const month = i === 0 || d.d === 1 ? new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) : null;
          return (
            <li key={d.day} title={`${longDay(d.day)}: ${taken ? (d.status === "booked" ? "booked" : "not available") : "free"}`} className={`relative rounded-md py-1.5 text-center text-xs font-semibold ${taken ? "bg-gray-200 dark:bg-zinc-800 text-gray-400 line-through" : "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300"}`} data-status={d.status}>
              {month && <span className="absolute -top-1.5 left-0.5 text-[8px] font-bold uppercase text-gray-500 no-underline">{month}</span>}
              {d.d}<span className="sr-only">{`, ${longDay(d.day)}: ${taken ? "taken" : "free"}`}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 flex gap-3 text-[11px] text-gray-500"><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-100 dark:bg-emerald-900" aria-hidden="true" />Free</span><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-gray-200 dark:bg-zinc-700" aria-hidden="true" />Taken</span><span>Pick the date on the next step.</span></p>
    </div>
  );
}

/**
 * The EPK is the formal booking one-sheet for promoters and venues (the profile at /u/… is the personal fan space).
 * Visitors get fees, availability and one-tap booking; the owner gets the same sheet plus their tools.
 * `ownerPreview` shows the owner what promoters see, with a bar to get back to editing.
 */
export default function EpkView({ e, signedIn, ownerPreview = false }: { e: Epk; signedIn: boolean; ownerPreview?: boolean }) {
  const o = e.owner;
  const first = e.name.split(" ")[0];
  const book = e.services.find((s) => s.fromPence === e.fromPence) ?? e.services[0];
  const genres = e.genres ?? [];
  const stats = keyStats({ ...e.stats, ...e.reach });
  const pdf = `/api/epk/${e.username}/pdf`;
  const qr = `/api/epk/${e.username}/qr`;
  const taking = e.press.available && e.services.length > 0;
  const sub = [e.tagline || e.headline, ...genres.slice(0, 2)].filter(Boolean).join(" · ");
  const hasPress = e.press.highlights.length > 0;

  return (
    <>
      {ownerPreview && (
        <div className="border-b border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40" data-testid="epk-owner-bar">
          <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-2.5 flex flex-wrap items-center gap-2 sm:gap-3">
            <p className="text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2 flex-1 min-w-[200px]"><Eye className="w-4 h-4 shrink-0" aria-hidden="true" />This is your press kit as promoters see it.</p>
            <Link href="/epk#press-edit" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-1.5 text-sm inline-flex items-center gap-1.5" data-testid="epk-owner-edit"><Pencil className="w-4 h-4" aria-hidden="true" />Edit press kit</Link>
            <a href={pdf} className={barBtn}><Download className="w-4 h-4" aria-hidden="true" />PDF</a>
            <CopyLink path={`/epk/${e.username}`} className={barBtn} />
          </div>
        </div>
      )}
      <div className={`mx-auto max-w-[1180px] px-4 sm:px-6 py-6 ${!o && book ? "pb-28 lg:pb-6" : ""}`}>
        {/* Header: who, where, available, fees from */}
        <section className={`${card} overflow-hidden`} data-testid="epk-hero">
          <div className="relative bg-zinc-950 text-white">
            {e.cover && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={e.cover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />
            )}
            <div className="relative px-5 sm:px-8 py-6 sm:py-8 flex flex-col md:flex-row md:items-center gap-5">
              {e.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={e.avatar} alt={e.name} className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl object-cover bg-white shrink-0" />
              ) : <div className="grid h-24 w-24 sm:h-28 sm:w-28 shrink-0 place-items-center rounded-2xl bg-emerald-800 text-4xl font-bold">{initials(e.name)}</div>}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold tracking-[0.18em] text-emerald-400 inline-flex items-center gap-1.5"><Stamp className="w-3.5 h-3.5" aria-hidden="true" />ELECTRONIC PRESS KIT</p>
                <h1 className="mt-1 text-3xl sm:text-4xl font-bold flex items-center gap-2 break-words">{e.name}{e.pro && <BadgeCheck className="w-6 h-6 text-emerald-400 shrink-0" aria-label="GRID Pro member" />}</h1>
                <p className="mt-1 text-sm sm:text-base text-gray-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                  {sub && <span>{sub}</span>}
                  {e.city && <span className="inline-flex items-center gap-1"><MapPin className="w-4 h-4" aria-hidden="true" />{e.city}</span>}
                  {e.press.travels && <span data-testid="epk-travels">· travels {e.press.travels}</span>}
                </p>
              </div>
              <div className="md:text-right shrink-0">
                {taking ? (
                  <span className="rounded-full bg-emerald-500 text-white text-sm font-bold px-3.5 py-1.5 inline-flex items-center gap-1.5" data-testid="epk-taking"><span className="w-2 h-2 rounded-full bg-white" aria-hidden="true" />Available for bookings</span>
                ) : (
                  <span className="rounded-full bg-white/15 text-white text-sm font-bold px-3.5 py-1.5 inline-flex items-center gap-1.5" data-testid="epk-not-taking">{e.press.available ? "Message for bookings" : "Not taking new bookings"}</span>
                )}
                {e.fromPence && taking ? <p className="mt-2 text-sm text-gray-300" data-testid="epk-fees-from">Fees from <b className="text-2xl text-white">{gbp(e.fromPence)}</b></p> : null}
              </div>
            </div>
          </div>
          {stats.length > 0 && (
            <div className={`grid grid-cols-2 ${["", "sm:grid-cols-1", "sm:grid-cols-2", "sm:grid-cols-3", "sm:grid-cols-4"][stats.length]} divide-x divide-gray-100 dark:divide-zinc-800 border-b border-gray-100 dark:border-zinc-800`} data-testid="epk-stats">
              {stats.map((s) => <div key={s.l} className="px-3 py-4 text-center"><b className="block text-2xl text-gray-900 dark:text-white">{s.v}</b><span className="text-xs text-gray-500">{s.l}</span></div>)}
            </div>
          )}
          {o && (
            <div className="px-5 sm:px-8 py-4 flex flex-wrap gap-2">
              <Link href="/profile/edit" className={btn2}><Pencil className="w-4 h-4" aria-hidden="true" />Edit profile &amp; bio</Link>
              <a href="#press-edit" className={btn2} data-testid="epk-edit-press"><Stamp className="w-4 h-4" aria-hidden="true" />Edit booking &amp; press</a>
              <Link href="/services/new" className={btn2}><CalendarDays className="w-4 h-4" aria-hidden="true" />Add a fee</Link>
            </div>
          )}
        </section>

        <div className="mt-6 grid grid-cols-12 gap-6">
          <main className="col-span-12 lg:col-span-8 space-y-4 min-w-0">
            {/* The one-sheet */}
            <section className={`${sec} divide-y divide-gray-100 dark:divide-zinc-800 [&>*]:pb-5 [&>*:last-child]:pb-0`}>
              <div id="about" className={part} data-testid="epk-about">
                <h2 className={label}>Bio</h2>
                {e.bio ? <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-gray-700 dark:text-gray-300">{e.bio}</p> : <p className="mt-2 text-sm text-gray-500">{o ? <>No bio yet. <Link href="/profile/edit" className="text-emerald-700 font-semibold">Add one</Link>: it&apos;s the first thing promoters read.</> : `${e.name} hasn't added a bio yet.`}</p>}
                {e.links.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{e.links.map((l) => <a key={l.key} href={l.href} target="_blank" rel="noopener noreferrer nofollow" className="rounded-full bg-gray-100 dark:bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-zinc-700">{l.label} ↗</a>)}</div>}
              </div>

              {(hasPress || o) && (
                <div id="press" className={part} data-testid="epk-press">
                  <h2 className={label}>Press</h2>
                  {!hasPress ? <p className="mt-2 text-sm text-gray-500">Add press quotes you can link to. <a href="#press-edit" className="text-emerald-700 font-semibold">Add press</a></p> : (
                    <ul className="mt-2 space-y-2.5">{e.press.highlights.map((h, i) => (
                      <li key={i} className="flex gap-2.5 text-[15px]">
                        <Quote className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="min-w-0"><i className="text-gray-900 dark:text-white break-words">&ldquo;{h.text}&rdquo;</i>{h.url && host(h.url) && <a href={h.url} target="_blank" rel="noopener noreferrer nofollow" className="ml-1.5 text-sm text-gray-500 hover:text-emerald-700 inline-flex items-center gap-0.5">— {host(h.url)}<ExternalLink className="w-3 h-3" aria-hidden="true" /></a>}</span>
                      </li>
                    ))}</ul>
                  )}
                </div>
              )}

              {(e.press.venues.length > 0 || o) && (
                <div className={part} data-testid="epk-venues">
                  <h2 className={label}>Played at</h2>
                  {e.press.venues.length === 0 ? <p className="mt-2 text-sm text-gray-500">List the venues and festivals you&apos;ve played. <a href="#press-edit" className="text-emerald-700 font-semibold">Add venues</a></p> : (
                    <ul className="mt-2 flex flex-wrap gap-2">{e.press.venues.map((v) => <li key={v} className="rounded-full bg-gray-100 dark:bg-zinc-800 px-3 py-1.5 text-sm font-bold text-gray-800 dark:text-gray-200">{v}</li>)}</ul>
                  )}
                </div>
              )}

              <div id="music" className={part} data-testid="epk-listen">
                <h2 className={label}>Listen</h2>
                {e.tracks.length === 0 ? <p className="mt-2 text-sm text-gray-500">{o ? <>No tracks yet. Share one with <b>Audio</b> in the post box on <Link href="/home" className="text-emerald-700 underline">Home</Link>.</> : "No tracks yet."}</p> : (
                  <ul className="mt-1 divide-y divide-gray-100 dark:divide-zinc-800">{e.tracks.slice(0, 6).map((t) => (
                    <li key={`${t.kind}-${t.id}`} className="flex items-center gap-3 py-2.5">
                      {t.audio ? <PlayCover id={t.id} url={t.audio} label={t.title} size="w-10 h-10" /> : <Play className="w-5 h-5 text-emerald-600 shrink-0 mx-2.5" aria-hidden="true" />}
                      <span className="flex-1 min-w-0 text-sm"><b className="block truncate text-gray-900 dark:text-white">{t.title}</b>{t.note && <span className="text-xs text-gray-500">{t.note}</span>}</span>
                      {t.action && t.href && <Link href={t.href} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded-full px-3 py-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">{t.action}</Link>}
                    </li>
                  ))}</ul>
                )}
              </div>

              <div id="gigs" className={part} data-testid="epk-upcoming">
                <h2 className={label}>Upcoming</h2>
                {e.upcoming.length === 0 ? <p className="mt-2 text-sm text-gray-500">{o ? <>Nothing coming up. <Link href="/organizer/events/new" className="text-emerald-700 font-semibold">Add a gig</Link> or <Link href="/sessions/new" className="text-emerald-700 font-semibold">host a Session</Link>.</> : "No upcoming dates."}</p> : (
                  <ul className="mt-2 space-y-2">{e.upcoming.map((u) => {
                    const dm = dayMonth(u.when);
                    return (
                      <li key={u.id} className="flex items-center gap-3 rounded-lg border border-gray-100 dark:border-zinc-800 p-2.5">
                        <span className="w-12 shrink-0 rounded-lg bg-emerald-700 text-white text-center py-1.5 leading-tight" aria-hidden="true"><b className="block text-lg">{dm.d}</b><span className="text-[10px] font-bold tracking-wider">{dm.m}</span></span>
                        <span className="flex-1 min-w-0"><b className="block truncate text-sm text-gray-900 dark:text-white">{u.title}</b><span className="text-xs text-gray-500">{when(u.when)}{u.where ? ` · ${u.where}` : ""}</span></span>
                        <Link href={u.href} className="rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold px-3 py-1.5">{u.kind === "event" ? "Tickets" : "Join"}</Link>
                      </li>
                    );
                  })}</ul>
                )}
              </div>

              {/* Downloads */}
              <div className={part} data-testid="epk-downloads">
                <h2 className={label}>Downloads</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {e.press.photos.length > 0 && <a href="#photos" className={dl}><ImageIcon className="w-4 h-4" aria-hidden="true" />Press photos ({e.press.photos.length})</a>}
                  {e.press.riderUrl && <a href={e.press.riderUrl} target="_blank" rel="noopener noreferrer nofollow" className={dl} data-testid="epk-rider"><FileText className="w-4 h-4" aria-hidden="true" />Tech rider</a>}
                  <a href={pdf} className={dl} data-testid="epk-pdf"><Download className="w-4 h-4" aria-hidden="true" />One-sheet PDF</a>
                  <a href={qr} className={dl} data-testid="epk-qr"><QrCode className="w-4 h-4" aria-hidden="true" />QR code</a>
                </div>
                {e.press.photos.length > 0 && (
                  <div id="photos" className="scroll-mt-20">
                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">{e.press.photos.map((u, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <a key={u + i} href={u} target="_blank" rel="noopener noreferrer nofollow"><img src={u} alt={`Press photo ${i + 1} of ${e.name}`} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover bg-gray-100" /></a>
                    ))}</div>
                    <p className="mt-2 text-xs text-gray-500">Free to use for press and gig promotion. Credit: {e.name}.</p>
                  </div>
                )}
                {o && !e.press.riderUrl && e.press.photos.length === 0 && <p className="mt-2 text-xs text-gray-500">Add press photos and your tech rider so venues have everything in one place. <a href="#press-edit" className="text-emerald-700 font-semibold">Add them</a></p>}
              </div>
            </section>

            {/* The owner's own services (visitors book from the box on the right) */}
            {o && (
              <section id="book" className={sec} data-testid="epk-book-card">
                <h2 className={h2}><CalendarDays className="w-5 h-5 text-emerald-600" aria-hidden="true" />Book me</h2>
                {e.services.length === 0 ? <p className="mt-2 text-sm text-gray-500">Add a service with a price so promoters can book you in one tap. <Link href="/services/new" className="text-emerald-700 font-semibold">Create a service</Link></p> : (
                  <>
                    {e.services.map((s) => <Link key={s.id} href={`/services/${s.id}`} className="mt-3 flex items-center justify-between gap-2 text-sm border border-gray-100 dark:border-zinc-800 rounded-lg p-2.5 hover:bg-gray-50 dark:hover:bg-zinc-800"><span className="truncate">{s.title}{s.rating ? <span className="text-xs text-gray-500"> · {s.rating.toFixed(1)} ★</span> : null}</span><b className="text-gray-900 dark:text-white whitespace-nowrap">{s.fromPence ? `from ${gbp(s.fromPence)}` : "Ask"}</b></Link>)}
                    <p className="mt-3 text-xs text-gray-500 flex items-center gap-1"><ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />Payment held by GRID until the gig is done</p>
                  </>
                )}
              </section>
            )}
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
                  <Link href={`/epk/${e.username}?preview=1`} className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline" data-testid="epk-see-public"><Eye className="w-4 h-4" aria-hidden="true" />See it as promoters do</Link>
                  <a href={pdf} className="mt-2 flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline"><Download className="w-4 h-4" aria-hidden="true" />Download your press kit PDF</a>
                </section>
              </>
            ) : (
              <>
                <section id="book" className={`${card} border-2 border-emerald-600 dark:border-emerald-600 p-5 lg:sticky lg:top-20 scroll-mt-20`} data-testid="epk-book-card">
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white">Book {first}</h2>
                  {(e.stats.rating || e.stats.gigs > 0) && <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">{e.stats.rating ? <><Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />{e.stats.rating.toFixed(1)} ({e.stats.reviews})</> : null}{e.stats.rating && e.stats.gigs > 0 ? " · " : ""}{e.stats.gigs > 0 ? `${e.stats.gigs} show${e.stats.gigs === 1 ? "" : "s"} booked on GRID` : ""}</p>}
                  {e.services.length > 0 ? (
                    <>
                      <BookBox services={e.services} first={first} userId={e.id} name={e.name} username={e.username} signedIn={signedIn}>
                        {e.press.available ? <Calendar days={e.calendar} /> : <p className="mt-4 rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 text-sm text-gray-600 dark:text-gray-300">{first} isn&apos;t taking new dates right now. Send a request or a message to ask about later dates.</p>}
                      </BookBox>
                      <ul className="mt-4 space-y-1.5 text-xs text-gray-600 dark:text-gray-400">
                        <li className="flex gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />Payment held by GRID until the gig is done</li>
                        <li className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />Agree the details in chat before you pay</li>
                        <li className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />GRID&apos;s dispute centre if anything goes wrong</li>
                      </ul>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">No set fees on GRID yet. Send a message to ask about dates and fees.</p>
                      <div className="mt-3 [&>span]:flex"><MessageButton userId={e.id} name={e.name} username={e.username} signedIn={signedIn} label={`Message ${first}`} className={`${btn2} w-full justify-center`} testId="epk-message-side" /></div>
                    </>
                  )}
                  {!signedIn && <p className="mt-3 text-xs text-gray-500">New to GRID? <Link href="/signup" className="font-bold text-emerald-700">Join free</Link> to book artists and pay safely.</p>}
                </section>
                <section className={`${card} p-5`} data-testid="epk-contact">
                  <p className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Mail className="w-4 h-4 text-emerald-600" aria-hidden="true" />Booking contact</p>
                  <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{e.press.contact ?? `${e.name} directly`} · via GRID messages</p>
                  <div className="mt-3 [&>span]:flex"><MessageButton userId={e.id} name={e.name} username={e.username} signedIn={signedIn} label="Message about a booking" className={`${btn2} w-full justify-center`} testId="epk-contact-message" /></div>
                </section>
                <section className={`${card} p-5`}>
                  <ShareButtons path={`/epk/${e.username}`} />
                  <p className="mt-3 pt-3 border-t border-gray-100 dark:border-zinc-800 text-sm text-center text-gray-600 dark:text-gray-400">Fan? <Link href={`/u/${e.username}`} className="font-semibold text-emerald-700 dark:text-emerald-400 underline" data-testid="epk-fan-link">Visit {first}&apos;s profile →</Link></p>
                </section>
              </>
            )}
          </aside>
        </div>
      </div>

      {/* Phones: booking is always one tap away */}
      {!o && book && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 flex items-center gap-3" data-testid="epk-phone-bar">
          <span className="flex-1 min-w-0"><span className="text-xs text-gray-500 block">Book {first}</span><b className="text-gray-900 dark:text-white">{e.fromPence ? `from ${gbp(e.fromPence)}` : "Ask for a price"}</b></span>
          <MessageButton userId={e.id} name={e.name} username={e.username} signedIn={signedIn} iconOnly className="rounded-full border border-emerald-600 p-2.5 text-emerald-700 dark:text-emerald-400" testId="epk-phone-message" />
          <a href="#book" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2.5 text-sm">Book now</a>
        </div>
      )}
    </>
  );
}
