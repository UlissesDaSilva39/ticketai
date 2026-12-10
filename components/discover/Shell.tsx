// GRID Discover: shared page frame (server component). Same look as Network, Messages and Notifications.
import Link from "next/link";
import { Building2, CalendarDays, Check, Crown, Disc3, MapPin, Megaphone, Mic2, Rocket, Search, Sparkles, Tent, TrendingUp } from "lucide-react";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { hrefWith, type Filters, type Kind } from "@/lib/discover/core";
import { trendingGenres } from "@/lib/discover/server";

export const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
export const pill = "rounded-full text-xs font-bold px-3 py-1.5 whitespace-nowrap inline-flex items-center justify-center gap-1";

const TABS: { id: Kind; label: string; Icon: typeof Mic2 }[] = [
  { id: "events", label: "Events", Icon: CalendarDays }, { id: "artists", label: "Artists", Icon: Mic2 }, { id: "venues", label: "Venues", Icon: Building2 },
  { id: "promoters", label: "Promoters", Icon: Megaphone }, { id: "festivals", label: "Festivals", Icon: Tent }, { id: "labels", label: "Labels", Icon: Disc3 },
];

const RAIL: Record<Kind, { title: string; text: string; cta: string; href: string; boost: string }> = {
  events: { title: "Promoter or venue?", text: "List your event on GRID for free. Sell tickets, fill the room and reach fans in your city.", cta: "List an event", href: "/organizer/events/new", boost: "events" },
  festivals: { title: "Running a festival?", text: "Put your line-up and dates in front of fans and artists across GRID. Free to list.", cta: "List a festival", href: "/organizer/events/new", boost: "festivals" },
  artists: { title: "Get booked more", text: "Add a service with a price and finish your press kit, then show up here when promoters search your city.", cta: "Improve my press kit", href: "/epk", boost: "artists" },
  venues: { title: "Own or book a venue?", text: "Get a venue profile, list your nights and let artists pitch to play.", cta: "List my venue", href: "/venues/join", boost: "venues" },
  promoters: { title: "Promote nights?", text: "List your events, build a following and find artists to book in one place.", cta: "List an event", href: "/organizer/events/new", boost: "promoters" },
  labels: { title: "Run a label or A&R?", text: "Take paid demos from artists, reply within 7 days and keep 50% of every review fee.", cta: "Start taking demos", href: "/promote?tab=review", boost: "labels" },
};

const HERO: Record<Kind, { title: (city: string) => string; text: string }> = {
  events: { title: (c) => `What's on${c ? ` in ${c}` : ""}`, text: "Real nights from GRID promoters and venues. Tickets, line-ups and who's going, all in one place." },
  festivals: { title: (c) => `Festivals${c ? ` near ${c}` : ""}`, text: "Line-ups and dates for the season ahead, straight from the organisers on GRID." },
  artists: { title: (c) => `Book, follow and work with artists${c ? ` in ${c}` : ""}`, text: "DJs, singers, producers and session players on GRID. Book safely: your payment is held until the gig is done." },
  venues: { title: (c) => `Venues${c ? ` in ${c}` : ""}`, text: "Clubs, bars and halls on GRID, with what's on next. Artists: pitch to play." },
  promoters: { title: (c) => `The promoters behind the nights${c ? ` in ${c}` : ""}`, text: "Follow the people who run the nights you love, and pitch yourself for their next line-up." },
  labels: { title: () => "Get heard by labels", text: "See who labels sign, and send your demo straight to their A&R. Guaranteed reply in 7 days, or your money back." },
};

export function Hero({ kind, f, quick }: { kind: Kind; f: Filters; quick?: { label: string; change: Partial<Record<keyof Filters, string>> }[] }) {
  const h = HERO[kind];
  const base = `/discover/${kind}`;
  return (
    <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="discover-hero">
      <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Discover · {TABS.find((t) => t.id === kind)?.label}</p>
      <h1 className="text-2xl font-bold mt-1">{h.title(f.city)}</h1>
      <p className="text-emerald-50/90 mt-1 text-sm">{h.text}</p>
      {quick && (
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          {quick.map((x) => {
            const on = Object.entries(x.change).every(([k, v]) => f[k as keyof Filters] === v);
            return <Link key={x.label} href={hrefWith(base, f, on ? Object.fromEntries(Object.keys(x.change).map((k) => [k, ""])) : x.change)} className={`rounded-full px-3 py-1.5 font-bold ${on ? "bg-white text-emerald-800" : "bg-white/10 border border-white/30 hover:bg-white/20"}`}>{x.label}</Link>;
          })}
        </div>
      )}
    </section>
  );
}

export function Tabs({ kind, f }: { kind: Kind; f: Filters }) {
  return (
    <nav className={`${card} px-2 flex gap-1 overflow-x-auto`} aria-label="Discover" data-testid="discover-tabs">
      {TABS.map(({ id, label, Icon }) => (
        <Link key={id} href={hrefWith(`/discover/${id}`, { ...f, chip: "", when: "", price: "" }, {})} aria-current={kind === id ? "page" : undefined}
          className={`px-3 py-3 text-sm font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border-b-2 ${kind === id ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900"}`}>
          <Icon className="w-4 h-4" aria-hidden="true" />{label}
        </Link>
      ))}
    </nav>
  );
}

export function SearchBar({ kind, f, placeholder, chips }: { kind: Kind; f: Filters; placeholder: string; chips: string[] }) {
  const base = `/discover/${kind}`;
  return (
    <section className={`${card} p-3 space-y-2`}>
      <form action={base} method="get" className="flex flex-wrap sm:flex-nowrap gap-2" role="search" data-testid="discover-search">
        {f.when && <input type="hidden" name="when" value={f.when} />}
        {f.price && <input type="hidden" name="price" value={f.price} />}
        <label className="flex-1 min-w-[12rem] flex items-center gap-2 rounded-full bg-gray-100 dark:bg-zinc-800 px-4 py-2 text-sm">
          <Search className="w-4 h-4 text-gray-500" aria-hidden="true" /><span className="sr-only">Search</span>
          <input name="q" defaultValue={f.q} maxLength={60} placeholder={placeholder} className="flex-1 bg-transparent outline-none text-gray-900 dark:text-white" />
        </label>
        <label className="flex items-center gap-1 rounded-full border border-gray-300 dark:border-zinc-700 px-3 text-sm font-semibold">
          <MapPin className="w-4 h-4 text-emerald-600" aria-hidden="true" /><span className="sr-only">City</span>
          <input name="city" defaultValue={f.city} maxLength={40} placeholder="Any city" className="w-24 bg-transparent outline-none py-2 text-gray-900 dark:text-white" />
        </label>
        <button type="submit" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-sm font-bold">Search</button>
      </form>
      <div className="flex flex-wrap gap-1.5" data-testid="discover-chips">
        <Link href={hrefWith(base, f, { chip: "" })} className={`rounded-full px-3 py-1 text-xs font-semibold border ${!f.chip ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500"}`}>All</Link>
        {chips.map((c) => <Link key={c} href={hrefWith(base, f, { chip: f.chip === c ? "" : c })} className={`rounded-full px-3 py-1 text-xs font-semibold border ${f.chip === c ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500"}`}>{c}</Link>)}
      </div>
    </section>
  );
}

export function Empty({ text, cta, href }: { text: string; cta: string; href: string }) {
  return (
    <div className={`${card} p-8 text-center`} data-testid="discover-empty">
      <Sparkles className="w-8 h-8 mx-auto text-emerald-600" aria-hidden="true" />
      <p className="mt-2 font-semibold text-gray-900 dark:text-white">{text}</p>
      <p className="text-sm text-gray-500">Try another search or city, or be the first here.</p>
      <Link href={href} className="mt-3 inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">{cta}</Link>
    </div>
  );
}

async function Rail({ kind, f, signedIn }: { kind: Kind; f: Filters; signedIn: boolean }) {
  const r = RAIL[kind];
  const trending = await trendingGenres(f.city).catch(() => []);
  return (
    <aside className="col-span-12 lg:col-span-3 space-y-4 min-w-0" aria-label="More on GRID">
      {!signedIn && (
        <section className={`${card} p-4 border-emerald-300`} data-testid="discover-join">
          <p className="font-bold text-gray-900 dark:text-white">Join GRID free</p>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Follow artists, save events, get booked and message anyone in music.</p>
          <Link href={`/signup?redirect=/discover/${kind}`} className="mt-3 block text-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-1.5">Create my free account</Link>
          <Link href={`/login?redirect=/discover/${kind}`} className="mt-2 block text-center text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Log in</Link>
        </section>
      )}
      {trending.length > 0 && (
        <section className={`${card} p-4`} data-testid="discover-trending">
          <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500 flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />Trending{f.city ? ` in ${f.city}` : " on GRID"}</h2>
          {trending.map((t) => <Link key={t.genre} href={hrefWith("/discover/artists", { ...f, chip: "", q: "" }, { q: t.genre })} className="mt-2 text-sm flex justify-between hover:underline"><span className="font-semibold text-gray-800 dark:text-gray-200">#{t.genre}</span><span className="text-xs text-gray-500">{t.count} artist{t.count === 1 ? "" : "s"}</span></Link>)}
        </section>
      )}
      <section className={`${card} p-4`}>
        <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1"><Sparkles className="w-4 h-4 text-emerald-600" aria-hidden="true" />{r.title}</p>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{r.text}</p>
        <Link href={signedIn ? r.href : `/signup?redirect=${encodeURIComponent(r.href)}`} data-cta={`discover-${kind}-supply`} className="mt-3 block text-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-1.5">{r.cta}</Link>
      </section>
      <section className={`${card} p-4`}>
        <span className="text-[10px] font-bold uppercase bg-amber-100 text-amber-800 rounded px-1.5 py-0.5">Boost</span>
        <p className="mt-2 font-bold text-gray-900 dark:text-white flex items-center gap-1"><Rocket className="w-4 h-4 text-emerald-600" aria-hidden="true" />Be featured here</p>
        <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Featured cards show first to everyone browsing {r.boost}. From £2.99 for 24 hours.</p>
        <Link href="/boost" data-cta={`discover-${kind}-boost`} className="mt-3 block text-center rounded-full border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 text-sm font-bold py-1.5">Boost me</Link>
      </section>
      <section className={`${card} p-4`}>
        <span className="text-[10px] font-bold uppercase bg-amber-100 text-amber-800 rounded px-1.5 py-0.5">Pro</span>
        <p className="mt-2 font-bold text-gray-900 dark:text-white flex items-center gap-1"><Crown className="w-4 h-4 text-amber-500" aria-hidden="true" />Stand out on GRID</p>
        {["Pro badge on every card", "Shown before free members in lists", "Unlimited gig applications and more chats"].map((x) => <p key={x} className="text-xs mt-1 flex items-center gap-1 text-gray-700 dark:text-gray-300"><Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />{x}</p>)}
        <Link href="/pro" data-cta={`discover-${kind}-pro`} className="mt-3 block text-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-1.5">Try Pro free</Link>
      </section>
    </aside>
  );
}

export async function Frame({ kind, f, signedIn, children }: { kind: Kind; f: Filters; signedIn: boolean; children: React.ReactNode }) {
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        {signedIn && <div className="hidden lg:block lg:col-span-3"><Sidebar /></div>}
        <main className={`col-span-12 ${signedIn ? "lg:col-span-6" : "lg:col-span-9"} space-y-4 min-w-0`}>{children}</main>
        <Rail kind={kind} f={f} signedIn={signedIn} />
      </div>
    </div>
  );
}
