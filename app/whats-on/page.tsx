import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, CalendarDays, MapPin, Megaphone, Radio, Search, Sparkles, Ticket, Users } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { ticketFromAllIn } from "@/lib/fees";
import { markSoldOut } from "@/lib/tickets/availability";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "What's on | GRID Live",
  description: "Gigs, club nights and live music near you: tonight, this weekend and picked for you. Get tickets on GRID.",
};

type Ev = {
  id: string; title: string; start_date: string; venue_name: string | null; venue_city: string | null; hero_image: string | null;
  organizer_id: string; featured_until: string | null; ticket_types: { price: number }[] | null; event_type: string | null;
};
type Card = Ev & { going: number; organizer: string | null; why?: string };

const CITIES = ["London", "Manchester", "Birmingham", "Bristol", "Leeds", "Glasgow"];
const WHEN = [
  { id: "", label: "Upcoming" },
  { id: "tonight", label: "Tonight" },
  { id: "weekend", label: "This weekend" },
  { id: "week", label: "Next 7 days" },
] as const;
const PRICE = [
  { id: "free", label: "Free" },
  { id: "under15", label: "Under £15" },
] as const;
const COLS = "id, title, start_date, venue_name, venue_city, hero_image, organizer_id, featured_until, ticket_types, event_type";

// Cheapest ticket on sale, booking fee included (UK law: no fees added only at checkout).
const fromPrice = (e: Ev) => ticketFromAllIn(e.ticket_types);
const priceLabel = (e: Ev) => {
  const p = fromPrice(e);
  return p === null ? "See prices" : p === 0 ? "Free" : `From £${p % 1 ? p.toFixed(2) : p}`;
};
// Dates in UK time, as people read them.
const ukDay = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
const dayLabel = (iso: string, now: Date) => {
  const d = new Date(iso);
  const tomorrow = new Date(now.getTime() + 86400000);
  if (ukDay(d) === ukDay(now)) return "Tonight";
  if (ukDay(d) === ukDay(tomorrow)) return "Tomorrow";
  return d.toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long" });
};
const timeLabel = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Start and end of the chosen time window (UK days). */
function windowFor(when: string, now: Date): [Date, Date | null] {
  const ukDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/London" }); // YYYY-MM-DD
  const endOfDay = (d: Date) => new Date(`${ukDate(d)}T23:59:59Z`);
  const startOfDay = (d: Date) => new Date(`${ukDate(d)}T00:00:00Z`);
  const plusDays = (n: number) => new Date(now.getTime() + n * 86400000);
  if (when === "tonight") return [now, endOfDay(now)];
  if (when === "week") return [now, plusDays(7)];
  if (when === "weekend") {
    const dow = new Date(`${ukDate(now)}T12:00:00Z`).getUTCDay(); // 0 Sun … 6 Sat
    if (dow === 5 || dow === 6 || dow === 0) return [now, endOfDay(plusDays(dow === 0 ? 0 : 7 - dow))];
    return [startOfDay(plusDays(5 - dow)), endOfDay(plusDays(7 - dow))];
  }
  return [now, null];
}

export default async function WhatsOnPage({ searchParams }: { searchParams: Promise<{ when?: string; city?: string; q?: string; price?: string }> }) {
  const sp = await searchParams;
  const when = WHEN.some((w) => w.id === sp.when) ? sp.when! : "";
  const price = PRICE.some((p) => p.id === sp.price) ? sp.price! : "";
  const city = CITIES.includes(sp.city ?? "") ? sp.city! : "";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const now = new Date();
  const [from, to] = windowFor(when, now);

  const supabase = await createServerSupabase();
  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Main list
  let list = admin.from("events").select(COLS).eq("status", "published").neq("is_test", true).gte("start_date", from.toISOString()).order("start_date", { ascending: true }).limit(120);
  if (to) list = list.lte("start_date", to.toISOString());
  if (city) list = list.ilike("venue_city", `%${city}%`);
  if (q) {
    const safe = q.replace(/[,()%*\\]/g, " ").trim();
    if (safe) list = list.or(`title.ilike.%${safe}%,venue_name.ilike.%${safe}%,venue_city.ilike.%${safe}%,description.ilike.%${safe}%`);
  }
  const [listRes, promoRes, liveRes, meRes] = await Promise.all([
    list,
    admin.from("events").select(COLS).eq("status", "published").neq("is_test", true).gt("featured_until", now.toISOString()).gte("start_date", now.toISOString()).order("start_date").limit(6),
    admin.from("live_streams").select("id", { count: "exact", head: true }).eq("status", "live"),
    user ? admin.from("profiles").select("city").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  // Sold-out ticket types never set the "From" price.
  await Promise.all([markSoldOut((listRes.data ?? []) as unknown as Ev[]), markSoldOut((promoRes.data ?? []) as unknown as Ev[])]);
  const events = ((listRes.data ?? []) as unknown as Ev[]).filter((e) => {
    const p = fromPrice(e);
    return price === "free" ? p === 0 : price === "under15" ? p !== null && p < 15 : true;
  });
  // Promoted events follow the same filters as the main list (city, dates, price).
  const promoted = ((promoRes.data ?? []) as unknown as Ev[]).filter((e) => {
    const p = fromPrice(e);
    const t = new Date(e.start_date);
    return (!city || (e.venue_city ?? "").toLowerCase().includes(city.toLowerCase())) && t >= from && (!to || t <= to) && (price === "free" ? p === 0 : price === "under15" ? p !== null && p < 15 : true);
  });
  const liveNow = liveRes.count ?? 0;
  const myCity = (meRes.data as { city: string | null } | null)?.city ?? null;

  // "Picked for you": only from real signals, each with its reason. Paid placement never counts.
  let picked: Card[] = [];
  let followIds = new Set<string>();
  if (user) {
    const [{ data: f }, { data: pool }] = await Promise.all([
      admin.from("follows").select("target_id").eq("follower_id", user.id).eq("target_type", "user").limit(2000),
      admin.from("events").select(COLS).eq("status", "published").neq("is_test", true).gte("start_date", now.toISOString()).order("start_date").limit(200),
    ]);
    followIds = new Set((f ?? []).map((r) => r.target_id as string));
    const poolEvents = (pool ?? []) as unknown as Ev[];
    const { data: friendsGoing } = followIds.size && poolEvents.length
      ? await admin.from("event_interest").select("event_id, user_id").eq("status", "going").in("user_id", [...followIds].slice(0, 500)).in("event_id", poolEvents.map((e) => e.id))
      : { data: [] };
    const friendCount = new Map<string, number>();
    for (const r of friendsGoing ?? []) friendCount.set(r.event_id, (friendCount.get(r.event_id) ?? 0) + 1);
    picked = poolEvents
      .map((e) => {
        const n = friendCount.get(e.id) ?? 0;
        const why = followIds.has(e.organizer_id) ? "From a promoter you follow" : n ? `${n} ${n === 1 ? "person" : "people"} you follow ${n === 1 ? "is" : "are"} going` : myCity && (e.venue_city ?? "").toLowerCase() === myCity.toLowerCase() ? `In ${myCity}, where you're based` : "";
        const score = (followIds.has(e.organizer_id) ? 3 : 0) + n * 2 + (why.startsWith("In ") ? 1 : 0);
        return { e, why, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || +new Date(a.e.start_date) - +new Date(b.e.start_date))
      .slice(0, 6)
      .map((x) => ({ ...x.e, why: x.why, going: 0, organizer: null }));
  }

  // Who's going + organiser names for everything shown.
  const shownIds = [...new Set([...events, ...promoted, ...picked].map((e) => e.id))];
  const orgIds = [...new Set([...events, ...promoted, ...picked].map((e) => e.organizer_id))];
  const [{ data: goingRows }, { data: orgs }] = await Promise.all([
    shownIds.length ? admin.from("event_interest").select("event_id").eq("status", "going").in("event_id", shownIds).limit(5000) : Promise.resolve({ data: [] }),
    orgIds.length ? admin.from("profiles").select("id, full_name, username").in("id", orgIds) : Promise.resolve({ data: [] }),
  ]);
  const going = new Map<string, number>();
  for (const r of goingRows ?? []) going.set(r.event_id, (going.get(r.event_id) ?? 0) + 1);
  const orgName = new Map((orgs ?? []).map((p) => [p.id, (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username) as string | null]));
  const enrich = (e: Ev & { why?: string }): Card => ({ ...e, going: going.get(e.id) ?? 0, organizer: orgName.get(e.organizer_id) ?? null });
  const cards = events.map(enrich);
  picked = picked.map(enrich);
  const promos = promoted.map(enrich);

  // Group the main list by day.
  const byDay = new Map<string, Card[]>();
  for (const c of cards) {
    const k = dayLabel(c.start_date, now);
    byDay.set(k, [...(byDay.get(k) ?? []), c]);
  }

  const link = (over: Record<string, string>) => {
    const p = new URLSearchParams({ ...(when && { when }), ...(city && { city }), ...(q && { q }), ...(price && { price }), ...over });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    const s = p.toString();
    return s ? `/whats-on?${s}` : "/whats-on";
  };
  const chip = (on: boolean) => `flex-none px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`;
  const heading = city || myCity || "the UK";
  const filtered = !!(when || city || q || price);

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block">
          <Sidebar />
        </aside>
        <main className="col-span-12 lg:col-span-9 space-y-6 min-w-0">
          <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-200 inline-flex items-center gap-1.5"><Ticket className="w-4 h-4" aria-hidden="true" /> GRID Live</p>
            <h1 className="text-3xl sm:text-4xl font-bold mt-2">What&apos;s on in {heading}</h1>
            <p className="text-emerald-50/90 mt-2 max-w-2xl">Gigs, club nights and live music. Find something for tonight, see who&apos;s going and get tickets in a few taps.</p>
            <form action="/whats-on" method="get" role="search" className="mt-6 max-w-2xl">
              <div className="flex items-center gap-2 bg-white rounded-full p-1.5 pl-4">
                <Search className="w-5 h-5 text-gray-400 flex-none" aria-hidden="true" />
                <label htmlFor="wo-q" className="sr-only">Search events</label>
                <input id="wo-q" name="q" defaultValue={q} placeholder="Search artists, venues, genres" className="flex-1 min-w-0 py-2 text-gray-900 bg-transparent focus:outline-none" />
                {when && <input type="hidden" name="when" value={when} />}
                {city && <input type="hidden" name="city" value={city} />}
                {price && <input type="hidden" name="price" value={price} />}
                <button type="submit" className="px-5 py-2 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700">Search</button>
              </div>
            </form>
          </section>

          <div className="space-y-3">
            <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="When">
              {WHEN.map((w) => <Link key={w.id || "all"} href={link({ when: w.id })} aria-current={when === w.id ? "page" : undefined} className={chip(when === w.id)}>{w.label}</Link>)}
              {PRICE.map((p) => <Link key={p.id} href={link({ price: price === p.id ? "" : p.id })} aria-pressed={price === p.id} className={chip(price === p.id)}>{p.label}</Link>)}
            </nav>
            <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="City">
              <Link href={link({ city: "" })} aria-current={!city ? "page" : undefined} className={chip(!city)}>All cities</Link>
              {CITIES.map((c) => <Link key={c} href={link({ city: c })} aria-current={city === c ? "page" : undefined} className={chip(city === c)}>{c}</Link>)}
            </nav>
          </div>

          {liveNow > 0 && (
            <Link href="/live" className="flex items-center gap-3 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-4 hover:border-emerald-400 transition-colors">
              <span className="relative flex w-3 h-3" aria-hidden="true"><span className="absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-60 motion-safe:animate-ping" /><span className="relative inline-flex w-3 h-3 rounded-full bg-red-600" /></span>
              <span className="flex-1 min-w-0"><span className="font-bold text-gray-900 dark:text-white"><Radio className="inline w-4 h-4 mr-1 text-emerald-600" aria-hidden="true" />Streaming now on GRID LIVE</span><span className="block text-sm text-gray-500">{liveNow} {liveNow === 1 ? "set is" : "sets are"} live right now</span></span>
              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">Watch</span>
            </Link>
          )}

          {!filtered && picked.length > 0 && (
            <section aria-labelledby="picked-h">
              <h2 id="picked-h" className="text-lg font-bold text-gray-900 dark:text-white mb-1 flex items-center gap-2"><Sparkles className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Picked for you</h2>
              <p className="text-sm text-gray-500 mb-3">Based on who you follow and where you&apos;re based. Never paid placement.</p>
              <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{picked.map((c) => <EventTile key={c.id} c={c} />)}</ul>
            </section>
          )}

          {promos.length > 0 && !q && (
            <section aria-labelledby="promo-h">
              <h2 id="promo-h" className="text-lg font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2"><Megaphone className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Featured events <span className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/30 px-2 py-0.5 rounded-full">Promoted</span></h2>
              <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{promos.slice(0, 3).map((c) => <EventTile key={c.id} c={c} promoted />)}</ul>
            </section>
          )}

          <section aria-labelledby="all-h" className="space-y-5">
            <h2 id="all-h" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><CalendarDays className="w-5 h-5 text-emerald-600" aria-hidden="true" /> {when === "tonight" ? "Tonight" : when === "weekend" ? "This weekend" : when === "week" ? "Next 7 days" : "All upcoming"}{city ? ` in ${city}` : ""} <span className="text-sm font-semibold text-gray-400">{cards.length}</span></h2>
            {cards.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 sm:p-12 text-center shadow-sm">
                <span className="w-12 h-12 mx-auto rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><CalendarDays className="w-6 h-6" /></span>
                <p className="font-bold text-gray-900 dark:text-white mt-3">No events match yet</p>
                <p className="text-sm text-gray-500 mt-1">{filtered ? "Try another day or city, or clear your filters." : "New events are added every day. Check back soon."}</p>
                {filtered && <Link href="/whats-on" className="mt-4 inline-block px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">See everything</Link>}
              </div>
            ) : (
              [...byDay.entries()].map(([day, list]) => (
                <div key={day}>
                  <h3 className="text-sm font-bold uppercase tracking-widest text-gray-500 mb-2">{day}</h3>
                  <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{list.map((c) => <EventTile key={c.id} c={c} promoted={!!c.featured_until && new Date(c.featured_until) > now} />)}</ul>
                </div>
              ))
            )}
          </section>

          <aside className="rounded-2xl bg-zinc-900 text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-4">
            <span className="w-12 h-12 rounded-xl bg-emerald-600 grid place-items-center flex-none" aria-hidden="true"><Megaphone className="w-6 h-6" /></span>
            <div className="flex-1">
              <p className="font-bold text-lg">Run events?</p>
              <p className="text-white/70 text-sm">List your event free, sell tickets with £0 commission and see who&apos;s coming.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={user ? "/organizer/events/new" : "/login?redirect=/organizer/events/new"} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold bg-white text-zinc-900 hover:bg-emerald-50">Create an event <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
              <Link href="/for-promoters" className="px-5 py-2.5 rounded-full font-bold border border-white/40 hover:bg-white/10">How it works</Link>
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
}

function EventTile({ c, promoted }: { c: Card; promoted?: boolean }) {
  return (
    <li>
      <Link href={`/event/${c.id}`} className="group h-full flex flex-col bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden shadow-sm hover:shadow-md hover:border-emerald-400 transition">
        <div className="relative h-36 bg-gradient-to-br from-emerald-700 to-zinc-900">
          {c.hero_image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.hero_image} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
          )}
          {promoted && <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-400 text-amber-950">Promoted</span>}
          {c.event_type === "live-stream" && <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-bold bg-black/60 text-white">Online</span>}
        </div>
        <div className="p-4 flex-1 flex flex-col">
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{timeLabel(c.start_date)}</p>
          <p className="mt-1 font-bold text-gray-900 dark:text-white line-clamp-2 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">{c.title}</p>
          {(c.venue_name || c.venue_city) && <p className="mt-1 text-sm text-gray-500 flex items-center gap-1 min-w-0"><MapPin className="w-3.5 h-3.5 flex-none" aria-hidden="true" /><span className="truncate">{[c.venue_name, c.venue_city].filter(Boolean).join(", ")}</span></p>}
          {c.organizer && <p className="text-xs text-gray-500 mt-0.5 truncate">By {c.organizer}</p>}
          {c.why && <p className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">Why: {c.why}</p>}
          <div className="mt-auto pt-3 flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-gray-900 dark:text-white">{priceLabel(c)}</span>
            <span className="flex items-center gap-3">
              {c.going > 0 && <span className="text-xs text-gray-500 inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" aria-hidden="true" /> {c.going} going</span>}
              <span className="px-3 py-1.5 rounded-full text-xs font-bold text-white bg-emerald-600 group-hover:bg-emerald-700">Get tickets</span>
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}
