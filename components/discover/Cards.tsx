// GRID Discover cards (server components with small interactive buttons inside).
import Link from "next/link";
import { BadgeCheck, Building2, CalendarDays, Disc3, Flame, MapPin, Send, Star, Ticket, Users } from "lucide-react";
import FollowButton from "@/components/FollowButton";
import { CardSaveButton } from "@/components/wallet/CardSaveButton";
import { priceLabel } from "@/lib/discover/core";
import type { EventCard, LabelCard, PersonCard } from "@/lib/discover/server";
import { card, pill } from "./Shell";

const G = ["from-sky-400 to-indigo-700", "from-amber-400 to-rose-600", "from-emerald-400 to-emerald-800", "from-fuchsia-400 to-purple-800", "from-orange-300 to-red-700", "from-teal-300 to-cyan-700"];
const grad = (id: string) => G[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % G.length];
const gbp = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const Featured = () => <span className="rounded bg-amber-400 text-zinc-900 text-[10px] font-bold uppercase px-1.5 py-0.5" data-testid="featured">Featured</span>;
const startsSoon = (iso: string) => Date.parse(iso) - Date.now() < 3 * 864e5;
const signupOr = (signedIn: boolean, href: string) => (signedIn ? href : `/signup?redirect=${encodeURIComponent(href)}`);

export function EventTile({ e }: { e: EventCard }) {
  const d = new Date(e.start);
  const day = d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "Europe/London" });
  const date = d.toLocaleDateString("en-GB", { day: "numeric", timeZone: "Europe/London" });
  const when = d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  const soon = startsSoon(e.start);
  return (
    <li className={`${card} overflow-hidden flex flex-col`} data-testid="event-card">
      <div className={`relative h-36 bg-gradient-to-br ${grad(e.id)}`}>
        {e.image && /^https:\/\//.test(e.image) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={e.image} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
        )}
        {e.featured && <span className="absolute top-2 left-2"><Featured /></span>}
        <CardSaveButton eventId={e.id} />
        <span className="absolute bottom-2 left-2 rounded-lg bg-white text-center px-2 py-1 leading-tight shadow"><b className="block text-[10px] text-rose-600 uppercase">{day}</b><b className="text-lg text-gray-900">{date}</b></span>
      </div>
      <div className="p-3 flex-1 flex flex-col">
        <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">{e.festival ? "Festival" : e.type && e.type !== "in-person" ? e.type.replace(/-/g, " ") : "Live event"}</span>
        <Link href={`/event/${e.id}`} className="font-bold text-gray-900 dark:text-white leading-snug hover:underline">{e.title}</Link>
        <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />{when}</p>
        {(e.venue || e.city) && <p className="text-xs text-gray-500 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" aria-hidden="true" />{[e.venue, e.city].filter(Boolean).join(", ")}</p>}
        {(e.going > 0 || soon) && <p className="mt-2 text-xs text-gray-600 dark:text-gray-400 flex items-center gap-2">{e.going > 0 && <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" aria-hidden="true" />{e.going} going</span>}{soon && <span className="text-rose-600 font-bold inline-flex items-center gap-0.5"><Flame className="w-3 h-3" aria-hidden="true" />Coming up soon</span>}</p>}
        <div className="mt-auto pt-3 flex items-center justify-between gap-2"><b className="text-sm text-gray-900 dark:text-white">{priceLabel(e.pricePence)}{!!e.pricePence && <span className="block text-[10px] font-normal text-gray-500">incl. booking fee</span>}</b><Link href={`/event/${e.id}`} className={`${pill} bg-emerald-600 hover:bg-emerald-700 text-white`} data-cta="event-tickets"><Ticket className="w-3.5 h-3.5" aria-hidden="true" />{e.pricePence === 0 ? "Get a free ticket" : "Get tickets"}</Link></div>
      </div>
    </li>
  );
}

export function PersonTile({ p, kind, signedIn, following }: { p: PersonCard; kind: "artists" | "venues" | "promoters"; signedIn: boolean; following: boolean }) {
  const profile = p.username ? `/u/${p.username}` : "#";
  const primary = kind === "artists"
    ? p.serviceId ? { label: "Book", href: `/services/${p.serviceId}`, cta: "artist-book" } : { label: "Press kit", href: p.username ? `/epk/${p.username}` : profile, cta: "artist-epk" }
    : kind === "venues" ? { label: p.upcoming ? "See what's on" : "Pitch to play", href: profile, cta: "venue-open" }
    : { label: p.upcoming ? `See ${p.upcoming} night${p.upcoming === 1 ? "" : "s"}` : "View profile", href: profile, cta: "promoter-open" };
  return (
    <li className={`${card} overflow-hidden flex flex-col`} data-testid="person-card">
      <div className={`h-16 bg-gradient-to-r ${grad(p.id)} relative`}>
        {p.cover && /^https:\/\//.test(p.cover) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.cover} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
        )}
        {p.featured && <span className="absolute top-2 left-2"><Featured /></span>}
      </div>
      <div className="px-4 pb-4 -mt-8 flex-1 flex flex-col">
        <Link href={profile} className="relative z-10 block w-16 h-16 rounded-full ring-4 ring-white dark:ring-zinc-900 overflow-hidden bg-emerald-800 text-white font-bold text-xl grid place-items-center">
          {p.avatar && /^https:\/\//.test(p.avatar) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.avatar} alt="" className="w-full h-full object-cover" />
          ) : initials(p.name)}
        </Link>
        <Link href={profile} className="mt-1 flex items-center gap-1 font-bold text-gray-900 dark:text-white hover:underline">{p.name}{p.pro && <><BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" /><span className="text-[9px] font-bold rounded bg-amber-100 text-amber-800 px-1">PRO</span></>}</Link>
        <p className="text-xs text-gray-500 truncate">{p.headline || p.line}</p>
        <p className="mt-1 text-xs text-gray-600 dark:text-gray-400 flex flex-wrap items-center gap-x-2">
          <span><b className="text-gray-900 dark:text-white">{p.followers.toLocaleString("en-GB")}</b> follower{p.followers === 1 ? "" : "s"}</span>
          {p.rating !== null && <span className="inline-flex items-center gap-0.5"><Star className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />{p.rating.toFixed(1)} ({p.reviews})</span>}
          {kind !== "artists" && p.upcoming > 0 && <span>{p.upcoming} upcoming</span>}
        </p>
        {kind === "artists" && <span className="mt-2 self-start rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold px-2 py-0.5">{p.fromPence ? `From ${gbp(p.fromPence)}` : p.openTo.length ? "Open to work" : "On GRID"}</span>}
        <div className="mt-auto pt-3 grid grid-cols-2 gap-2">
          <Link href={signupOr(signedIn, primary.href)} className={`${pill} bg-emerald-600 hover:bg-emerald-700 text-white`} data-cta={primary.cta}>{primary.label}</Link>
          <span className="[&>button]:w-full [&>button]:justify-center [&>button]:!px-2 [&>button]:!py-1.5 [&>button]:!text-xs [&>button]:!gap-1 [&_svg]:!w-3.5 [&_svg]:!h-3.5"><FollowButton targetType="user" targetId={p.id} initialCount={p.followers} initialFollowing={following} signedIn={signedIn} variant="grid" /></span>
        </div>
      </div>
    </li>
  );
}

export function PlaceTile({ v }: { v: { id: string; name: string; city: string | null; image: string | null; capacity: number | null; upcoming: number } }) {
  return (
    <li className={`${card} p-4 flex items-center gap-4`} data-testid="place-card">
      <span className={`w-14 h-14 rounded-xl bg-gradient-to-br ${grad(v.id)} grid place-items-center overflow-hidden shrink-0`}>
        {v.image && /^https:\/\//.test(v.image) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={v.image} alt="" className="w-full h-full object-cover" />
        ) : <Building2 className="w-7 h-7 text-white" aria-hidden="true" />}
      </span>
      <span className="flex-1 min-w-0"><b className="block text-gray-900 dark:text-white truncate">{v.name}</b><span className="block text-xs text-gray-500">{[v.city, v.capacity ? `Capacity ${v.capacity.toLocaleString("en-GB")}` : null].filter(Boolean).join(" · ")}</span>
        <span className="text-xs text-gray-600 dark:text-gray-400">{v.upcoming ? `${v.upcoming} upcoming event${v.upcoming === 1 ? "" : "s"}` : "No events listed yet"}</span></span>
      <Link href={`/discover/events?q=${encodeURIComponent(v.name)}`} className={`${pill} border border-emerald-600 text-emerald-700 dark:text-emerald-400`}>See what&apos;s on</Link>
    </li>
  );
}

export function LabelRow({ l, signedIn }: { l: LabelCard; signedIn: boolean }) {
  const demoHref = l.demo ? `/submit?to=${l.demo.reviewerId}&kind=demo` : null;
  return (
    <li className={`${card} p-4 flex flex-wrap sm:flex-nowrap items-center gap-4`} data-testid="label-card">
      <span className={`w-14 h-14 rounded-xl bg-gradient-to-br ${grad(l.key)} grid place-items-center shrink-0`}><Disc3 className="w-7 h-7 text-white" aria-hidden="true" /></span>
      <span className="flex-1 min-w-0">
        {l.profile?.username ? <Link href={`/u/${l.profile.username}`} className="flex items-center gap-1 font-bold text-gray-900 dark:text-white hover:underline">{l.name}{l.verified && <BadgeCheck className="w-4 h-4 text-emerald-600" aria-label="Label page on GRID" />}</Link>
          : <b className="flex items-center gap-1 text-gray-900 dark:text-white">{l.name}{l.verified && <BadgeCheck className="w-4 h-4 text-emerald-600" aria-label="Label page on GRID" />}</b>}
        {l.city && <span className="block text-xs text-gray-500">{l.city}</span>}
        <span className="mt-1 flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
          {l.roster.length > 0 && <span className="flex -space-x-1.5">{l.roster.map((a) => <span key={a.name} title={a.name} className="w-6 h-6 rounded-full ring-2 ring-white dark:ring-zinc-900 bg-emerald-700 text-white text-[8px] font-bold grid place-items-center overflow-hidden">{a.avatar && /^https:\/\//.test(a.avatar) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.avatar} alt="" className="w-full h-full object-cover" />
          ) : initials(a.name)}</span>)}</span>}
          {l.rosterCount ? `${l.rosterCount} artist${l.rosterCount === 1 ? "" : "s"} on GRID` : "Label on GRID"}{l.demo ? ` · Replies in ${l.demo.replyDays} days` : ""}
        </span>
      </span>
      <span className="text-right shrink-0">
        {l.demo ? <><b className="block text-sm text-gray-900 dark:text-white">{gbp(l.demo.pricePence)} demo</b><Link href={signupOr(signedIn, demoHref!)} className={`${pill} mt-1 bg-emerald-600 hover:bg-emerald-700 text-white`} data-cta="label-demo"><Send className="w-3.5 h-3.5" aria-hidden="true" />Send a demo</Link></>
          : <Link href={`/discover/artists?q=${encodeURIComponent(l.name)}`} className={`${pill} border border-emerald-600 text-emerald-700 dark:text-emerald-400`}>See their artists</Link>}
      </span>
    </li>
  );
}
