import Link from "next/link";
import { BadgeCheck, CalendarDays, Check, Crown, Download, ExternalLink, Eye, Headphones, MapPin, Pencil, QrCode, Quote, Radio, ShieldCheck, Sparkles, Stamp, Star } from "lucide-react";
import type { Epk } from "@/lib/epk/server";
import SupportCard from "@/components/support/SupportCard";
import { PlayCover } from "@/components/remix/bits";
import { BookBox, BoostButton, CopyLink, MessageButton, PressEditor, ShareButtons } from "./Actions";

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const label = "text-xs font-bold uppercase tracking-wider text-gray-500";
const h2 = "text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2";
const sec = `${card} p-5 sm:p-6 scroll-mt-20`;
const btn2 = "rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 font-bold px-4 py-2 text-sm inline-flex items-center gap-1.5 hover:bg-emerald-50 dark:hover:bg-emerald-900/20";
const barBtn = "rounded-full border border-emerald-600 bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 font-bold px-3 py-1.5 text-sm inline-flex items-center gap-1.5 hover:bg-emerald-50";
const gbp = (n: number) => `£${(n / 100).toLocaleString("en-GB", { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dayMonth = (iso: string) => {
  const d = new Date(iso);
  return { d: d.toLocaleString("en-GB", { timeZone: "Europe/London", day: "2-digit" }), m: d.toLocaleString("en-GB", { timeZone: "Europe/London", month: "short" }).toUpperCase() };
};
const compact = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "")}k` : n.toLocaleString("en-GB"));
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return null; } };

/**
 * The press kit. Visitors get the booking page; the owner gets the same page plus their tools
 * (strength, views, Boost, press editor). `ownerPreview` shows the owner what promoters see,
 * with a bar to get back to editing.
 */
export default function EpkView({ e, signedIn, ownerPreview = false }: { e: Epk; signedIn: boolean; ownerPreview?: boolean }) {
  const o = e.owner;
  const first = e.name.split(" ")[0];
  const book = e.services.find((s) => s.fromPence === e.fromPence) ?? e.services[0];
  const genres = e.genres ?? [];
  const stats = [
    e.stats.followers ? { v: compact(e.stats.followers), l: e.stats.followers === 1 ? "follower" : "followers" } : null,
    e.stats.gigs ? { v: String(e.stats.gigs), l: `gig${e.stats.gigs === 1 ? "" : "s"} booked on GRID` } : null,
    e.stats.rating ? { v: `${e.stats.rating.toFixed(1)} ★`, l: `${e.stats.reviews} review${e.stats.reviews === 1 ? "" : "s"}` } : null,
    e.stats.licences ? { v: String(e.stats.licences), l: `licence${e.stats.licences === 1 ? "" : "s"} sold` } : null,
    e.stats.remixes ? { v: String(e.stats.remixes), l: `official remix${e.stats.remixes === 1 ? "" : "es"}` } : null,
  ].filter(Boolean).slice(0, 4) as { v: string; l: string }[];
  const hasPress = e.press.highlights.length > 0 || e.press.photos.length > 0 || !!e.press.riderUrl;
  const tabs = [
    { id: "about", l: "About" },
    { id: "music", l: "Music" },
    (hasPress || o) && { id: "press", l: "Press" },
    { id: "gigs", l: "Gigs" },
    { id: "book", l: "Book" },
  ].filter(Boolean) as { id: string; l: string }[];
  const pdf = `/api/epk/${e.username}/pdf`;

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
      <div className={`mx-auto max-w-[1180px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6 ${!o && book ? "pb-28 lg:pb-6" : ""}`}>
        <main className="col-span-12 lg:col-span-8 space-y-4 min-w-0">
          {/* Header */}
          <section className={`${card} overflow-hidden`} data-testid="epk-hero">
            <div className="relative h-40 sm:h-52">
              {e.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={e.cover} alt="" className="h-full w-full object-cover" />
              ) : <div className="h-full bg-gradient-to-r from-zinc-900 via-emerald-900 to-emerald-600" />}
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/5 to-transparent" />
              <span className="absolute top-3 left-3 rounded-full bg-black/60 text-white text-[11px] font-bold tracking-wider px-2.5 py-1 inline-flex items-center gap-1"><Stamp className="w-3.5 h-3.5" aria-hidden="true" />ELECTRONIC PRESS KIT</span>
            </div>
            <div className="px-5 sm:px-6 pb-5">
              <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4 -mt-12">
                {e.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.avatar} alt={e.name} className="relative z-10 h-28 w-28 rounded-2xl object-cover ring-4 ring-white dark:ring-zinc-900 bg-white shrink-0" />
                ) : <div className="relative z-10 grid h-28 w-28 shrink-0 place-items-center rounded-2xl bg-emerald-800 text-4xl font-bold text-white ring-4 ring-white dark:ring-zinc-900">{e.name.slice(0, 1).toUpperCase()}</div>}
                <div className="min-w-0 flex-1 sm:pb-1">
                  <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-2 break-words">{e.name}{e.pro && <BadgeCheck className="w-6 h-6 text-emerald-600 shrink-0" aria-label="GRID Pro member" />}</h1>
                  {(e.tagline ?? e.headline) && <p className="text-sm text-gray-600 dark:text-gray-400">{e.tagline ?? e.headline}</p>}
                </div>
              </div>
              {(e.city || genres.length > 0 || e.services.length > 0) && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  {e.city && <span className="inline-flex items-center gap-1 text-gray-600 dark:text-gray-400 mr-1"><MapPin className="w-3.5 h-3.5" aria-hidden="true" />{e.city}</span>}
                  {genres.map((g) => <span key={g} className="rounded-full bg-gray-100 dark:bg-zinc-800 px-2.5 py-1 font-semibold text-gray-700 dark:text-gray-200">{g}</span>)}
                  {e.services.length > 0 && <span className="rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 font-bold inline-flex items-center gap-1" data-testid="epk-taking"><span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />Taking bookings</span>}
                </div>
              )}
              {stats.length > 0 && (
                <div className={`mt-4 grid grid-cols-2 ${["", "sm:grid-cols-1", "sm:grid-cols-2", "sm:grid-cols-3", "sm:grid-cols-4"][stats.length]} gap-2`} data-testid="epk-stats">
                  {stats.map((s) => <div key={s.l} className="rounded-lg bg-[#f4f2ee] dark:bg-zinc-800 px-3 py-2.5"><b className="block text-xl text-gray-900 dark:text-white">{s.v}</b> <span className="text-xs text-gray-500">{s.l}</span></div>)}
                </div>
              )}
              <div className={`mt-4 flex flex-wrap gap-2 ${o ? "" : "lg:hidden"}`}>
                {o ? (
                  <>
                    <Link href="/profile/edit" className={btn2}><Pencil className="w-4 h-4" aria-hidden="true" />Edit profile &amp; bio</Link>
                    <a href="#press-edit" className={btn2} data-testid="epk-edit-press"><Stamp className="w-4 h-4" aria-hidden="true" />Edit press &amp; photos</a>
                  </>
                ) : book ? <Link href={`/services/${book.id}`} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 text-sm inline-flex items-center gap-1.5" data-testid="epk-book"><CalendarDays className="w-4 h-4" aria-hidden="true" />Book {first}{e.fromPence ? ` · from ${gbp(e.fromPence)}` : ""}</Link> : null}
                {!o && <MessageButton userId={e.id} name={e.name} username={e.username} signedIn={signedIn} />}
                <a href={pdf} className={btn2} data-testid="epk-pdf"><Download className="w-4 h-4" aria-hidden="true" />Press kit PDF</a>
              </div>
            </div>
            <nav aria-label="Press kit sections" className="border-t border-gray-100 dark:border-zinc-800 px-3 sm:px-4 flex gap-1 overflow-x-auto text-sm font-semibold">
              {tabs.map((t) => <a key={t.id} href={`#${t.id}`} className="px-3 py-3 border-b-2 border-transparent whitespace-nowrap text-gray-600 dark:text-gray-300 hover:text-emerald-700 hover:border-emerald-600">{t.l}</a>)}
            </nav>
          </section>

          {/* About */}
          <section id="about" className={sec} data-testid="epk-about">
            <h2 className={h2}>About</h2>
            {e.bio ? <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-gray-700 dark:text-gray-300">{e.bio}</p> : <p className="mt-2 text-sm text-gray-500">{o ? <>No bio yet. <Link href="/profile/edit" className="text-emerald-700 font-semibold">Add one</Link>: it&apos;s the first thing promoters read.</> : `${e.name} hasn't added a bio yet.`}</p>}
            {e.links.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{e.links.map((l) => <a key={l.key} href={l.href} target="_blank" rel="noopener noreferrer nofollow" className="rounded-full bg-gray-100 dark:bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-zinc-700">{l.label} ↗</a>)}</div>}
          </section>

          {/* Music */}
          <section id="music" className={sec} data-testid="epk-listen">
            <h2 className={h2}><Headphones className="w-5 h-5 text-emerald-600" aria-hidden="true" />Music</h2>
            {e.tracks.length === 0 ? <p className="mt-2 text-sm text-gray-500">{o ? <>No tracks yet. Share one with <b>Audio</b> in the post box on <Link href="/home" className="text-emerald-700 underline">Home</Link>.</> : "No tracks yet."}</p> : (
              <ul className="mt-2 divide-y divide-gray-100 dark:divide-zinc-800">{e.tracks.slice(0, 6).map((t, i) => (
                <li key={`${t.kind}-${t.id}`} className="flex items-center gap-3 py-3">
                  <span className="text-sm text-gray-400 w-4 text-right" aria-hidden="true">{i + 1}</span>
                  <PlayCover id={t.id} url={t.audio} label={t.title} size="w-11 h-11" />
                  <span className="flex-1 min-w-0 text-sm"><b className="block truncate text-gray-900 dark:text-white">{t.title}</b>{t.note && <span className="text-xs text-gray-500">{t.note}</span>}</span>
                  {t.action && t.href && <Link href={t.href} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded-full px-3 py-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">{t.action}</Link>}
                </li>
              ))}</ul>
            )}
          </section>

          {/* Press */}
          {(hasPress || o) && (
            <section id="press" className={sec} data-testid="epk-press">
              <h2 className={h2}><Sparkles className="w-5 h-5 text-emerald-600" aria-hidden="true" />Press &amp; highlights</h2>
              {!hasPress ? <p className="mt-2 text-sm text-gray-500">Add press quotes, photos and your tech rider below. <a href="#press-edit" className="text-emerald-700 font-semibold">Add press</a></p> : (
                <>
                  {e.press.highlights.length > 0 && <div className="mt-3 grid sm:grid-cols-2 gap-3">{e.press.highlights.map((h, i) => (
                    <div key={i} className="rounded-lg border border-gray-100 dark:border-zinc-800 bg-[#faf9f7] dark:bg-zinc-800/50 p-3.5 flex gap-2.5">
                      <Quote className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <span className="text-sm min-w-0"><b className="font-semibold text-gray-900 dark:text-white break-words">{h.text}</b>{h.url && host(h.url) && <a href={h.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-0.5 flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 hover:underline">{host(h.url)}<ExternalLink className="w-3 h-3" aria-hidden="true" /></a>}</span>
                    </div>
                  ))}</div>}
                  {(e.press.photos.length > 0 || e.press.riderUrl) && (
                    <div className="mt-4 flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-gray-900 dark:text-white">{e.press.photos.length > 0 ? "Press photos" : ""}</p>
                      {e.press.riderUrl && <a href={e.press.riderUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-xs font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" aria-hidden="true" />Tech rider</a>}
                    </div>
                  )}
                  {e.press.photos.length > 0 && (
                    <>
                      <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2">{e.press.photos.map((u, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <a key={u + i} href={u} target="_blank" rel="noopener noreferrer nofollow"><img src={u} alt={`Press photo ${i + 1} of ${e.name}`} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover bg-gray-100 dark:bg-zinc-800" /></a>
                      ))}</div>
                      <p className="mt-2 text-xs text-gray-500">Free to use for press and gig promotion. Credit: {e.name}.</p>
                    </>
                  )}
                </>
              )}
            </section>
          )}

          {/* Gigs */}
          <section id="gigs" className={sec} data-testid="epk-upcoming">
            <h2 className={h2}><Radio className="w-5 h-5 text-emerald-600" aria-hidden="true" />Upcoming gigs &amp; sessions</h2>
            {e.upcoming.length === 0 ? <p className="mt-2 text-sm text-gray-500">{o ? <>Nothing coming up. <Link href="/organizer/events/new" className="text-emerald-700 font-semibold">Add a gig</Link> or <Link href="/sessions/new" className="text-emerald-700 font-semibold">host a Session</Link>.</> : "No upcoming dates."}</p> : (
              <ul className="mt-3 space-y-2">{e.upcoming.map((u) => {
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
            <section id="book" className={`${card} p-5 lg:sticky lg:top-20 scroll-mt-20`} data-testid="epk-book-card">
              <p className={label}>Book {first}</p>
              {e.services.length > 0 ? (
                <>
                  {e.fromPence ? <p className="mt-1 text-gray-900 dark:text-white"><span className="text-sm text-gray-500">from </span><b className="text-3xl">{gbp(e.fromPence)}</b></p> : null}
                  {(e.stats.rating || e.stats.gigs > 0) && <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">{e.stats.rating ? <><Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />{e.stats.rating.toFixed(1)} from {e.stats.reviews} review{e.stats.reviews === 1 ? "" : "s"}</> : null}{e.stats.rating && e.stats.gigs ? " · " : ""}{e.stats.gigs ? `${e.stats.gigs} gig${e.stats.gigs === 1 ? "" : "s"} on GRID` : ""}</p>}
                  <BookBox services={e.services} first={first} userId={e.id} name={e.name} username={e.username} signedIn={signedIn} />
                  <ul className="mt-4 space-y-1.5 text-xs text-gray-600 dark:text-gray-400">
                    <li className="flex gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />Payment held by GRID until the gig is done</li>
                    <li className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />Agree the details in chat before you pay</li>
                    <li className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />GRID&apos;s dispute centre if anything goes wrong</li>
                  </ul>
                </>
              ) : (
                <>
                  <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Not taking bookings on GRID yet. Send a message to ask about dates and fees.</p>
                  <div className="mt-3 [&>span]:flex"><MessageButton userId={e.id} name={e.name} username={e.username} signedIn={signedIn} label={`Message ${first}`} className={`${btn2} w-full justify-center`} testId="epk-message-first" /></div>
                </>
              )}
              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-zinc-800 flex items-center gap-3">
                <span className="grid place-items-center h-12 w-12 rounded-lg border border-gray-200 dark:border-zinc-700 shrink-0" aria-hidden="true"><QrCode className="w-7 h-7 text-gray-800 dark:text-gray-200" /></span>
                <span className="flex-1 min-w-0 text-xs text-gray-600 dark:text-gray-400"><b className="block text-sm text-gray-900 dark:text-white">Press kit PDF</b>Photo, bio, prices, gigs and a QR code to this page.</span>
                <a href={pdf} className="rounded-full border border-gray-300 dark:border-zinc-700 p-2 text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zinc-800" aria-label="Download the press kit PDF" data-testid="epk-pdf-side"><Download className="w-4 h-4" aria-hidden="true" /></a>
              </div>
              <div className="mt-3"><ShareButtons path={`/epk/${e.username}`} /></div>
              {!signedIn && <p className="mt-3 text-xs text-gray-500">New to GRID? <Link href="/signup" className="font-bold text-emerald-700">Join free</Link> to book artists and pay safely.</p>}
            </section>
          )}
          {/* Visitors: buy them a coffee, and open their shop */}
          {!o && !ownerPreview && <SupportCard creatorId={e.id} name={e.name} username={e.username} signedIn={signedIn} loginBack={`/epk/${e.username}`} />}
        </aside>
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
