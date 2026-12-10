"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import MessageButton from "@/components/MessageButton";
import ProBadge from "@/components/ProBadge";
import PersonActions, { type Connection } from "@/components/network/PersonActions";
import PersonAvatar from "@/components/network/PersonAvatar";
import CatchUp from "@/components/network/CatchUp";
import { roleLabel } from "@/lib/display";
import { openToLabels } from "@/lib/open-to";
import { CalendarPlus, Headphones, Pause, Play, Rocket } from "lucide-react";
import { SessionsRow, HireSection, ShopSection, BoostProfileCard, type NetworkExtrasData } from "@/components/network/NetworkExtras";
import PromoPost from "@/components/messages/PromoPost";
import GrowRail from "@/components/messages/GrowRail";
import MiniMix from "@/components/notifications/MiniMix";
import WhatsNew from "@/components/notifications/WhatsNew";
import NewsToast, { type Toast } from "@/components/notifications/NewsToast";
import { gbp } from "@/lib/posts/shop";
import { FeaturedJobsCard, InviteCard, NetworkStats, PitchPackCard, WorkWithNetwork } from "@/components/network/Marketplace";

const NETWORK_TOASTS: Toast[] = [
  { title: "Get booked from your network", body: "List a service (mixing, DJ sets, vocals) and people can book and pay you safely.", cta: "Offer a service", href: "/services/new" },
  { title: "Be the first face people see", body: "Boost your profile to the top of People you may know, with a Featured label.", cta: "Boost my profile", href: "/boost" },
  { title: "Host a paid GRID Session", body: "Run a live masterclass or A&R session for your network and keep 90% of ticket sales.", cta: "Host a session", href: "/sessions/new" },
];

// My Network: connection requests, music-focused suggestions, and the people
// directory (Discover / Connections / Following / Followers). Real data only.

type Suggested = {
  id: string;
  name: string;
  username: string;
  avatar: string | null;
  role: string | null;
  genre: string | null;
  city: string | null;
  headline: string | null;
  openTo: string[];
  mutualCount: number;
  mutualFirst: string | null;
  mutualAvatars?: { name: string; avatar: string | null }[];
  connection: Connection;
  following: boolean;
  requestedAt?: string | null;
};
type NetworkData = {
  counts: { connections: number; following: number; followers: number; invitations: number; sent: number; events: number; pages: number };
  invitations: Suggested[];
  groups: { id: string; title: string; people: Suggested[] }[];
  newNearby: Suggested[];
  hasProfileBasics: boolean;
  viewers?: {
    premium: boolean;
    count: number;
    total: number;
    items: { id: string | null; name: string | null; username: string | null; avatar: string | null; headline: string; viewedAt?: string }[];
  };
};

type View = "grow" | "catchup" | "discover" | "connections" | "following" | "followers";

// Outline icons in the style of the rest of GRID's UI.
const Icon = ({ d }: { d: string }) => (
  <svg className="h-5 w-5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.7} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);
const ICONS = {
  connections: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
  follow: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
  groups: "M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198v.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z",
  events: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  pages: "M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4",
  search: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z",
};

type SidebarItem = { label: string; icon: string; count?: (c: NetworkData["counts"]) => number; view?: View; href?: string; soon?: boolean };
const SIDEBAR: SidebarItem[] = [
  { label: "Connections", icon: ICONS.connections, count: (c) => c.connections, view: "connections" },
  { label: "Following & followers", icon: ICONS.follow, count: (c) => c.following + c.followers, view: "following" },
  { label: "Groups", icon: ICONS.groups, href: "/groups" },
  { label: "Events", icon: ICONS.events, count: (c) => c.events, href: "/events" },
  { label: "Artists & venues", icon: ICONS.pages, count: (c) => c.pages, href: "/discover" },
  { label: "Find people", icon: ICONS.search, view: "discover" },
];

function Avatar({ p, size = 56 }: { p: { name: string; avatar: string | null; openTo?: string[] }; size?: number }) {
  return <PersonAvatar name={p.name} src={p.avatar} openTo={p.openTo} size={size} />;
}

/** "Hassan and 2 other mutual connections", with tiny photos when available. */
function Mutuals({ count, first, avatars }: { count: number; first: string | null; avatars?: { name: string; avatar: string | null }[] }) {
  if (!count || !first) return null;
  const rest = count - 1;
  return (
    <span className="mt-1 flex items-center justify-center gap-1 text-[11px] text-gray-500">
      {avatars && avatars.length > 0 ? (
        <span className="mr-1 flex -space-x-1.5">
          {avatars.map((m, i) => (
            <PersonAvatar key={i} name={m.name} src={m.avatar} size={18} />
          ))}
        </span>
      ) : (
        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d={ICONS.connections} />
        </svg>
      )}
      {first}
      {rest > 0 ? ` and ${rest} other mutual connection${rest === 1 ? "" : "s"}` : " is a mutual connection"}
    </span>
  );
}

export default function NetworkPage() {
  const [view, setView] = useState<View>("grow");
  const [data, setData] = useState<NetworkData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAllInvites, setShowAllInvites] = useState(false);
  const [extras, setExtras] = useState<NetworkExtrasData | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [nowPlaying, setNowPlaying] = useState<{ id: string; playing: boolean } | null>(null);

  // Sessions, services, items for sale, and Listen / Book / Featured for each suggested person.
  const peopleKey = data ? data.groups.flatMap((g) => g.people.map((p) => p.id)).join(",") : null;
  useEffect(() => {
    if (peopleKey === null) return;
    let live = true;
    fetch(`/api/network/extras?ids=${encodeURIComponent(peopleKey)}`, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d && setExtras(d))
      .catch(() => undefined);
    return () => { live = false; };
  }, [peopleKey]);

  function listen(trackId: string, src: string) {
    const a = audioRef.current;
    if (!a) return;
    if (nowPlaying?.id === trackId) { if (a.paused) a.play().catch(() => undefined); else a.pause(); return; }
    a.src = src;
    setNowPlaying({ id: trackId, playing: false });
    a.play().catch(() => setNowPlaying(null));
  }

  const load = useCallback(() => {
    fetch("/api/network", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError("Could not load your network."));
  }, []);
  useEffect(load, [load]);

  async function respond(senderId: string, action: "accept" | "ignore") {
    setData((d) => (d ? { ...d, invitations: d.invitations.filter((i) => i.id !== senderId), counts: { ...d.counts, invitations: d.counts.invitations - 1, connections: d.counts.connections + (action === "accept" ? 1 : 0) } } : d));
    await fetch("/api/connections/respond", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ senderId, action }),
    }).catch(() => undefined);
  }

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <audio ref={audioRef} preload="none" onPlay={() => setNowPlaying((n) => (n ? { ...n, playing: true } : n))} onPause={() => setNowPlaying((n) => (n ? { ...n, playing: false } : n))} onEnded={() => setNowPlaying(null)} />
      <div className="mx-auto max-w-[1400px] px-4 py-6 grid grid-cols-12 gap-6">
        {/* LEFT: Manage my network */}
        <aside className="col-span-12 md:col-span-4 lg:col-span-3 space-y-3">
          <nav aria-label="Manage my network" className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm overflow-hidden">
            <p className="px-4 py-3 text-base font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-zinc-800">Manage my network</p>
            <ul className="py-1">
              {SIDEBAR.map((s) => {
                const active = !!s.view && view === s.view;
                const cls = `flex w-full items-center gap-3 px-4 py-3 text-sm font-semibold transition-colors ${
                  active ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800 hover:text-emerald-700"
                } ${s.soon ? "cursor-default opacity-70" : ""}`;
                const inner = (
                  <>
                    <span className="text-emerald-600 dark:text-emerald-400"><Icon d={s.icon} /></span>
                    <span className="flex-1 text-left">{s.label}</span>
                    {s.soon ? (
                      <span className="rounded bg-gray-100 dark:bg-zinc-800 px-1.5 text-[10px] font-bold uppercase text-gray-500">Soon</span>
                    ) : s.count && data ? (
                      <span className="text-sm text-gray-500">{s.count(data.counts).toLocaleString("en-GB")}</span>
                    ) : null}
                  </>
                );
                return (
                  <li key={s.label}>
                    {s.href ? (
                      <Link href={s.href} className={cls}>
                        {inner}
                      </Link>
                    ) : (
                      <button type="button" onClick={() => s.view && setView(s.view)} aria-current={active} disabled={s.soon} className={cls}>
                        {inner}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
          <InviteCard />
          {data && !data.hasProfileBasics && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-900/20 p-4 text-sm">
              <p className="font-bold text-emerald-900 dark:text-emerald-300">Get better suggestions</p>
              <p className="mt-1 text-emerald-800 dark:text-emerald-400">Add your genre and city so we can introduce you to the right people.</p>
              <Link href="/profile/edit" className="mt-2 inline-block font-bold text-emerald-800 dark:text-emerald-300 hover:underline">
                Update profile →
              </Link>
            </div>
          )}
        </aside>

        {/* MAIN */}
        <main className="col-span-12 md:col-span-8 lg:col-span-6 space-y-4 min-w-0">
          {(view === "grow" || view === "catchup") && (
            <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">My network</p>
              <h1 className="text-2xl sm:text-3xl font-bold mt-1">Turn connections into paid work</h1>
              <p className="text-emerald-50/90 mt-2 max-w-xl">Book artists, send demos to A&amp;R, find venues that are hiring. Pay through GRID: bookings are held until the work is done.</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => setView("discover")} className="px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50">Find people</button>
                <Link href="/boost" data-cta="network-hero-boost" className="px-5 py-2.5 rounded-full font-bold border-2 border-white/70 text-white hover:bg-white/10 inline-flex items-center gap-1.5"><Rocket className="w-4 h-4" aria-hidden="true" />Boost my profile</Link>
                {data && (
                  <p className="text-sm text-emerald-50/90">
                    <strong className="text-white">{data.counts.connections.toLocaleString("en-GB")}</strong> connections · <strong className="text-white">{data.counts.followers.toLocaleString("en-GB")}</strong> followers
                  </p>
                )}
              </div>
              <NetworkStats />
            </section>
          )}
          {(view === "grow" || view === "catchup") && (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm px-4" role="tablist">
              {(["grow", "catchup"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={view === t}
                  onClick={() => setView(t)}
                  className={`px-4 py-3 text-sm font-semibold border-b-2 ${view === t ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900"}`}
                >
                  {t === "grow" ? "Grow" : "Catch up"}
                </button>
              ))}
            </div>
          )}

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          {view === "grow" && (
            <>
              <WorkWithNetwork />
              {/* Invitations */}
              <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm">
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-zinc-800">
                  <h2 className="text-base font-bold text-gray-900 dark:text-white">Invitations {data ? `(${data.invitations.length})` : ""}</h2>
                  {data && data.invitations.length > 3 && (
                    <button type="button" onClick={() => setShowAllInvites((s) => !s)} className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
                      {showAllInvites ? "Show less" : "Show all"}
                    </button>
                  )}
                </div>
                {!data ? (
                  <div className="h-20 animate-pulse" />
                ) : data.invitations.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-gray-500">No pending invitations.</p>
                ) : (
                  <ul>
                    {(showAllInvites ? data.invitations : data.invitations.slice(0, 3)).map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 border-b last:border-b-0 border-gray-100 dark:border-zinc-800">
                        <Link href={`/u/${p.username}`}>
                          <Avatar p={p} size={64} />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-gray-900 dark:text-white">
                            <Link href={`/u/${p.username}`} className="font-bold hover:underline">{p.name}</Link> wants to connect
                          </p>
                          <p className="line-clamp-1 text-xs text-gray-600 dark:text-gray-400">{p.headline || roleLabel(p.role, p.genre)}</p>
                          <div className="[&>span]:justify-start">
                            <Mutuals count={p.mutualCount} first={p.mutualFirst} avatars={p.mutualAvatars} />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => respond(p.id, "ignore")} className="rounded-full px-4 py-1.5 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800">
                            Ignore
                          </button>
                          <button type="button" onClick={() => respond(p.id, "accept")} className="rounded-full border border-emerald-600 px-4 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-zinc-800">
                            Accept
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {extras && <SessionsRow d={extras} />}

              {/* Who viewed your profile (Premium shows who; others see blurred hints) */}
              {data?.viewers && <ProfileViewers v={data.viewers} />}

              {/* Suggestion groups */}
              {!data
                ? [0, 1].map((i) => <div key={i} className="h-56 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse" />)
                : data.groups.map((g) => (
                    <section key={g.id} className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4">
                      <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-gray-900 dark:text-white">{g.title}</h2>
                        <button type="button" onClick={() => setView("discover")} className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
                          See all
                        </button>
                      </div>
                      <ul className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {[...g.people].sort((a, b) => Number(!!extras?.people[b.id]?.featured) - Number(!!extras?.people[a.id]?.featured)).map((p) => (
                          <li key={p.id} className="relative flex flex-col items-center overflow-hidden rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center transition hover:shadow-md hover:border-emerald-400">
                            {/* banner strip, green when the person is "Open to…" */}
                            {extras?.people[p.id]?.featured && <span className="absolute top-2 left-2 z-10 text-[9px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 rounded px-1.5 py-0.5" data-testid="featured">Featured</span>}
                            <div className={`h-14 w-full ${p.openTo.length ? "bg-gradient-to-r from-emerald-600 to-emerald-400" : "bg-gradient-to-r from-emerald-100 to-emerald-50 dark:from-emerald-900/50 dark:to-zinc-800"}`} />
                            <Link href={`/u/${p.username}`} className="-mt-9 flex flex-col items-center px-3">
                              <span className="rounded-full bg-white dark:bg-zinc-900 p-1">
                                <Avatar p={p} size={72} />
                              </span>
                              <span className="mt-2 line-clamp-1 text-sm font-bold text-gray-900 dark:text-white hover:underline">{p.name}</span>
                            </Link>
                            <span className="line-clamp-2 min-h-[2rem] px-3 text-xs text-gray-600 dark:text-gray-400">{p.headline || roleLabel(p.role, p.genre)}</span>
                            {p.city && <span className="text-[11px] text-gray-400">{p.city}</span>}
                            {openToLabels(p.openTo)[0] && (
                              <span className="mt-1 rounded-full bg-emerald-50 dark:bg-emerald-900/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                {openToLabels(p.openTo)[0].label}
                              </span>
                            )}
                            <Mutuals count={p.mutualCount} first={p.mutualFirst} />
                            {(() => {
                              const x = extras?.people[p.id];
                              const t = x?.track;
                              const on = !!t && nowPlaying?.id === t.id;
                              return (
                                <>
                                  {t && (
                                    <button type="button" onClick={() => listen(t.id, t.audio)} className="mt-2 mx-3 flex w-[calc(100%-1.5rem)] items-center gap-2 rounded-lg bg-gray-50 dark:bg-zinc-800 p-1.5 text-left hover:bg-emerald-50 dark:hover:bg-zinc-700" aria-label={on && nowPlaying?.playing ? `Pause ${t.title}` : `Listen to ${t.title}`}>
                                      <span className="w-7 h-7 shrink-0 rounded bg-emerald-600 grid place-items-center">{on && nowPlaying?.playing ? <Pause className="w-3.5 h-3.5 text-white fill-white" /> : <Play className="w-3.5 h-3.5 text-white fill-white" />}</span>
                                      <span className="min-w-0 text-[11px]"><b className="block truncate text-gray-900 dark:text-white">{t.title}</b><span className="text-gray-500">{on && nowPlaying?.playing ? "Playing" : "Listen"}</span></span>
                                    </button>
                                  )}
                                  {x?.service && (
                                    <span className="mt-1.5 px-3 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center justify-center gap-1 truncate">
                                      <Headphones className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />{x.service.pricePence !== null ? `From ${gbp(x.service.pricePence)}` : "Bookable"}
                                    </span>
                                  )}
                                  <div className="mt-auto w-full px-3 pb-3 pt-3 space-y-1.5">
                                    <PersonActions personId={p.id} connection={p.connection} following={p.following} compact />
                                    {x?.service && (
                                      <Link href={x.service.href} title={x.service.title} className="flex items-center justify-center gap-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5" data-testid="card-book">
                                        <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />Book
                                      </Link>
                                    )}
                                  </div>
                                </>
                              );
                            })()}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
              {data && data.groups.length === 0 && (
                <p className="text-center text-sm text-gray-500">No new suggestions right now — try “Find people”.</p>
              )}
              {extras && <HireSection d={extras} />}
              {extras && <ShopSection d={extras} />}
            </>
          )}

          {view === "catchup" && <CatchUp onFindPeople={() => setView("discover")} />}

          {(view === "discover" || view === "connections" || view === "following" || view === "followers") && (
            <PeopleDirectory tab={view} onBack={() => setView("grow")} />
          )}
        </main>

        {/* RIGHT: promotions, music and GRID products */}
        <aside className="col-span-12 md:col-span-8 md:col-start-5 lg:col-start-auto lg:col-span-3 space-y-4 min-w-0" aria-label="More on GRID">
          <FeaturedJobsCard />
          <BoostProfileCard />
          <PitchPackCard />
          <PromoPost compact />
          <MiniMix />
          <WhatsNew />
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4"><GrowRail /></div>
        </aside>
      </div>
      <NewsToast items={NETWORK_TOASTS} storageKey="grid:news-toast:network" />
    </div>
  );
}

// ---------------- Who viewed your profile ----------------

function viewedAgo(iso?: string) {
  if (!iso) return "";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d}d ago`;
}

function ProfileViewers({ v }: { v: NonNullable<NetworkData["viewers"]> }) {
  const scroller = useRef<HTMLUListElement>(null);
  const scroll = (dir: number) => scroller.current?.scrollBy({ left: dir * 240, behavior: "smooth" });

  return (
    <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm bg-gradient-to-br from-emerald-500 to-emerald-800" /> Premium
          </p>
          <h2 className="text-base font-bold text-gray-900 dark:text-white">
            {v.count > 0 ? (
              <>
                {v.count} {v.count === 1 ? "person" : "people"} viewed your profile <span className="font-normal text-gray-500">· last 90 days</span>
              </>
            ) : (
              "People who viewed your profile"
            )}
          </h2>
        </div>
        <div className={`flex gap-1 ${v.count > 2 ? "" : "invisible"}`}>
          <button type="button" onClick={() => scroll(-1)} aria-label="Scroll left" className="grid h-8 w-8 place-items-center rounded-full border border-gray-300 dark:border-zinc-700 text-gray-600 hover:bg-gray-100 dark:hover:bg-zinc-800">
            &lsaquo;
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label="Scroll right" className="grid h-8 w-8 place-items-center rounded-full border border-gray-300 dark:border-zinc-700 text-gray-600 hover:bg-gray-100 dark:hover:bg-zinc-800">
            &rsaquo;
          </button>
        </div>
      </div>

      {v.count === 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 p-4">
          <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.7} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-gray-900 dark:text-white">No profile views yet</p>
            <p className="text-xs text-gray-500">
              Get discovered: add a headline, tick “Open to…”, and post a track. Visits from the last 90 days appear here.
            </p>
          </div>
          <Link href="/profile/edit" className="rounded-full border border-emerald-600 px-4 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-zinc-800">
            Improve profile
          </Link>
        </div>
      )}

      <ul ref={scroller} className={`mt-3 flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${v.count === 0 ? "hidden" : ""}`}>
        {v.items.map((p, i) => (
          <li key={p.id ?? i} className="flex w-60 flex-shrink-0 items-center gap-3 rounded-2xl border border-gray-200 dark:border-zinc-800 p-3">
            {v.premium && p.username ? (
              <>
                <Link href={`/u/${p.username}`}>
                  <PersonAvatar name={p.name ?? ""} src={p.avatar} size={44} />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/u/${p.username}`} className="block truncate text-sm font-bold text-gray-900 dark:text-white hover:underline">{p.name}</Link>
                  <p className="line-clamp-1 text-xs text-gray-500">{p.headline}</p>
                  <p className="text-[11px] text-gray-400">Viewed {viewedAgo(p.viewedAt)}</p>
                </div>
              </>
            ) : (
              <>
                {/* Anonymised for non-Premium members */}
                <span aria-hidden="true" className="h-11 w-11 flex-shrink-0 rounded-full bg-gradient-to-br from-gray-300 to-gray-400 dark:from-zinc-600 dark:to-zinc-700 blur-[2px]" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold text-gray-900 dark:text-white">{p.headline}</p>
                  <p className="text-[11px] text-gray-400">Viewed {viewedAgo(p.viewedAt)}</p>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>

      {!v.premium && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2">
          <p className="text-sm text-emerald-900 dark:text-emerald-200">
            {v.count > 0 ? "See exactly who viewed you — and reach out first." : "With Premium you'll see exactly who views your profile."}
          </p>
          <Link href="/pro" className="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
            Upgrade to see who
          </Link>
        </div>
      )}
    </section>
  );
}

// ---------------- People directory (search + filters) ----------------

type Person = {
  id: string;
  name: string;
  username: string;
  avatar: string | null;
  role: string | null;
  genre: string | null;
  city: string | null;
  bio: string | null;
  headline: string | null;
  openTo: string[];
  following: boolean;
  tier: "pro" | "premium" | null;
};

const ROLES = [
  { value: "", label: "All roles" },
  { value: "artist", label: "Artists / Producers" },
  { value: "venue", label: "Venues" },
  { value: "promoter", label: "Promoters" },
  { value: "a_and_r", label: "A&R" },
  { value: "record_company", label: "Labels" },
  { value: "attendee", label: "Fans" },
];

const TITLES: Record<string, string> = {
  discover: "Find people",
  connections: "Your connections",
  following: "People you follow",
  followers: "Your followers",
};

function PeopleDirectory({ tab, onBack }: { tab: "discover" | "connections" | "following" | "followers"; onBack: () => void }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [city, setCity] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (offset: number) => {
      const params = new URLSearchParams({ tab, q, role, city, offset: String(offset) });
      const res = await fetch(`/api/people?${params}`, { credentials: "include", cache: "no-store" });
      if (!res.ok) throw new Error("Could not load people.");
      return (await res.json()) as { people: Person[]; hasMore: boolean };
    },
    [tab, q, role, city]
  );

  useEffect(() => {
    let alive = true;
    setPeople(null);
    setError(null);
    const t = setTimeout(() => {
      fetchPage(0)
        .then((d) => alive && (setPeople(d.people), setHasMore(d.hasMore)))
        .catch((e) => alive && (setError(e.message), setPeople([])));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [fetchPage]);

  async function more() {
    setLoadingMore(true);
    try {
      const d = await fetchPage(people?.length ?? 0);
      setPeople((cur) => [...(cur ?? []), ...d.people.filter((p) => !cur?.some((c) => c.id === p.id))]);
      setHasMore(d.hasMore);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load more.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function toggleFollow(p: Person) {
    const next = !p.following;
    setPeople((cur) => (cur ?? []).map((x) => (x.id === p.id ? { ...x, following: next } : x)));
    try {
      const res = await fetch("/api/follows/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ targetType: "user", targetId: p.id, following: next }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setPeople((cur) => (cur ?? []).map((x) => (x.id === p.id ? { ...x, following: !next } : x)));
    }
  }

  const input = "w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";

  return (
    <>
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} aria-label="Back to My Network" className="grid h-8 w-8 place-items-center rounded-full text-gray-600 hover:bg-gray-100 dark:hover:bg-zinc-800">
            &larr;
          </button>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">{TITLES[tab]}</h1>
        </div>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or @username" aria-label="Search people" className={input} />
          <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role" className={input}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" aria-label="Filter by city" className={input} />
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {people === null ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-44 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse" />
          ))}
        </div>
      ) : people.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-10 text-center">
          <p className="font-bold text-gray-900 dark:text-white">
            {tab === "connections" ? "No connections yet" : tab === "following" ? "You're not following anyone yet" : tab === "followers" ? "No followers yet" : "No one matches those filters"}
          </p>
          <p className="mt-1 text-sm text-gray-500">{tab === "discover" ? "Try a different name, role or city." : "Go to Grow to find people to connect with."}</p>
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {people.map((p) => (
              <li key={p.id} className="flex flex-col rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm transition hover:shadow-md hover:border-emerald-400">
                <Link href={`/u/${p.username}`} className="flex items-center gap-3 group">
                  <Avatar p={p} size={60} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-bold text-gray-900 dark:text-white group-hover:underline">{p.name}</span>
                      {p.tier && <ProBadge tier={p.tier} />}
                    </span>
                    <span className="block line-clamp-2 text-xs text-gray-600 dark:text-gray-400">{p.headline || roleLabel(p.role, p.genre)}</span>
                    <span className="block truncate text-[11px] text-gray-400">
                      @{p.username}
                      {p.city ? ` · ${p.city}` : ""}
                    </span>
                  </span>
                </Link>
                {openToLabels(p.openTo).length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {openToLabels(p.openTo).map((o) => (
                      <span key={o.value} className="rounded-full bg-emerald-50 dark:bg-emerald-900/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                        {o.label}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-auto pt-4 flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => toggleFollow(p)}
                    aria-pressed={p.following}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold ${p.following ? "bg-gray-200 text-gray-700 dark:bg-zinc-700 dark:text-gray-200" : "bg-emerald-600 text-white hover:bg-emerald-700"}`}
                  >
                    {p.following ? "Following" : "Follow"}
                  </button>
                  <MessageButton otherUserId={p.id} />
                </div>
              </li>
            ))}
          </ul>
          {hasMore && (
            <button
              type="button"
              onClick={more}
              disabled={loadingMore}
              className="w-full py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400 bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 hover:bg-emerald-50 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              {loadingMore ? "Loading…" : "Show more people"}
            </button>
          )}
        </>
      )}
    </>
  );
}
