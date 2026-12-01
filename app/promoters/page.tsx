import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarDays, Megaphone, Search, Ticket } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { PUBLIC_PROMOTER_COLUMNS } from "@/lib/db/public-columns";
import { Sidebar } from "@/components/sidebar/Sidebar";
import FollowToggle from "@/components/follow/FollowToggle";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Promoters | GRID",
  description: "Find the promoters behind the nights you love. Follow them for new events, or get booked.",
};

type Promoter = {
  id: string;
  user_id: string | null;
  display_name: string | null;
  bio: string | null;
  city: string | null;
  verified: boolean | null;
  next_event: unknown;
  event_count: number | null;
  tickets_sold: number | null;
  photos: unknown;
  slug: string | null;
  instagram: string | null;
};

const CITIES = ["London", "Manchester", "Birmingham", "Bristol", "Leeds", "Glasgow"];
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "P";
const firstPhoto = (p: unknown): string | null => (Array.isArray(p) && typeof p[0] === "string" ? p[0] : typeof p === "string" && p.startsWith("http") ? p : null);
const nextEvent = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : v && typeof v === "object" && "title" in v && typeof (v as { title: unknown }).title === "string" ? (v as { title: string }).title : null);
const compact = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`);

export default async function PromotersPage({ searchParams }: { searchParams: Promise<{ q?: string; city?: string; verified?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const city = CITIES.includes(sp.city ?? "") ? sp.city! : "";
  const verifiedOnly = sp.verified === "1";

  const supabase = await createServerSupabase();
  const [{ data: { user } }, promotersRes] = await Promise.all([
    supabase.auth.getUser(),
    (() => {
      let query = supabase.from("promoters").select(PUBLIC_PROMOTER_COLUMNS).order("verified", { ascending: false }).order("event_count", { ascending: false, nullsFirst: false }).limit(60);
      if (city) query = query.ilike("city", `%${city}%`);
      if (verifiedOnly) query = query.eq("verified", true);
      // Search name, bio and city. Commas/brackets are removed so they can't change the filter.
      if (q) {
        const safe = q.replace(/[,()%*\\]/g, " ").trim();
        if (safe) query = query.or(`display_name.ilike.%${safe}%,bio.ilike.%${safe}%,city.ilike.%${safe}%`);
      }
      return query;
    })(),
  ]);
  const promoters = (promotersRes.data ?? []) as unknown as Promoter[];
  const loadFailed = !!promotersRes.error;

  let followed = new Set<string>();
  if (user && promoters.length) {
    const { data } = await supabase.from("follows").select("target_id").eq("follower_id", user.id).eq("target_type", "promoter").in("target_id", promoters.map((p) => p.id));
    followed = new Set((data ?? []).map((r) => r.target_id as string));
  }

  const link = (over: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q && { q }), ...(city && { city }), ...(verifiedOnly && { verified: "1" }), ...over });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    const s = p.toString();
    return s ? `/promoters?${s}` : "/promoters";
  };
  const chip = (on: boolean) => `flex-none px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`;

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block">
          <Sidebar />
        </aside>
        <main className="col-span-12 lg:col-span-9 space-y-6 min-w-0">
          <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-200 inline-flex items-center gap-1.5"><Megaphone className="w-4 h-4" aria-hidden="true" /> Discover</p>
            <h1 className="text-3xl sm:text-4xl font-bold mt-2">Promoters</h1>
            <p className="text-emerald-50/90 mt-2 max-w-2xl">The people behind the nights you love. Follow them to hear about new events first, or get in touch to get booked.</p>
            <form action="/promoters" method="get" className="mt-6 flex flex-col sm:flex-row gap-3 max-w-2xl" role="search">
              <div className="flex-1 flex items-center gap-2 bg-white rounded-full p-1.5 pl-4">
                <Search className="w-5 h-5 text-gray-400 flex-none" aria-hidden="true" />
                <label htmlFor="pr-q" className="sr-only">Search promoters</label>
                <input id="pr-q" name="q" defaultValue={q} placeholder="Search by name, city or sound" className="flex-1 min-w-0 py-2 text-gray-900 bg-transparent focus:outline-none" />
                {city && <input type="hidden" name="city" value={city} />}
                {verifiedOnly && <input type="hidden" name="verified" value="1" />}
                <button type="submit" className="px-5 py-2 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700">Search</button>
              </div>
            </form>
          </section>

          <div className="space-y-3">
            <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter by city">
              <Link href={link({ city: "" })} aria-current={!city ? "page" : undefined} className={chip(!city)}>All cities</Link>
              {CITIES.map((c) => (
                <Link key={c} href={link({ city: c })} aria-current={city === c ? "page" : undefined} className={chip(city === c)}>{c}</Link>
              ))}
            </nav>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link href={link({ verified: verifiedOnly ? "" : "1" })} aria-pressed={verifiedOnly} className={`inline-flex items-center gap-1.5 ${chip(verifiedOnly)}`}>
                <BadgeCheck className="w-4 h-4" aria-hidden="true" /> Verified only
              </Link>
              <p className="text-sm text-gray-500" role="status">{loadFailed ? "" : `${promoters.length} ${promoters.length === 1 ? "promoter" : "promoters"}${city ? ` in ${city}` : ""}${q ? ` matching “${q}”` : ""}`}</p>
            </div>
          </div>

          {loadFailed ? (
            <p className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 text-center text-gray-600 dark:text-gray-400">Promoters couldn&apos;t be loaded right now. Please try again in a minute.</p>
          ) : promoters.length === 0 ? (
            <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 sm:p-12 text-center shadow-sm">
              <span className="w-12 h-12 mx-auto rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Megaphone className="w-6 h-6" /></span>
              <p className="font-bold text-gray-900 dark:text-white mt-3">No promoters found</p>
              <p className="text-sm text-gray-500 mt-1">{q || city || verifiedOnly ? "Try another city or clear your search." : "Promoters who join GRID will appear here."}</p>
              {(q || city || verifiedOnly) && <Link href="/promoters" className="mt-4 inline-block px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Clear filters</Link>}
            </section>
          ) : (
            <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {promoters.map((p) => {
                const name = p.display_name || "Promoter";
                const href = p.user_id ? `/organizers/${p.user_id}` : null;
                const photo = firstPhoto(p.photos);
                const upcoming = nextEvent(p.next_event);
                return (
                  <li key={p.id} className="h-full flex flex-col bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 shadow-sm hover:shadow-md hover:border-emerald-400 transition">
                    <div className="flex items-start gap-3">
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photo} alt="" className="w-12 h-12 rounded-full object-cover flex-none" />
                      ) : (
                        <span aria-hidden="true" className="w-12 h-12 rounded-full grid place-items-center bg-emerald-700 text-white font-bold flex-none">{initials(name)}</span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1 min-w-0">
                          {href ? <Link href={href} className="truncate hover:text-emerald-700 dark:hover:text-emerald-400">{name}</Link> : <span className="truncate">{name}</span>}
                          {p.verified && <BadgeCheck className="w-4 h-4 text-emerald-600 flex-none" aria-label="Verified" />}
                        </p>
                        {p.city && <p className="text-sm text-gray-500 truncate">{p.city}</p>}
                      </div>
                    </div>
                    {p.bio && <p className="text-sm text-gray-600 dark:text-gray-400 mt-3 line-clamp-3">{p.bio}</p>}
                    {upcoming && (
                      <p className="mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2 text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5 min-w-0">
                        <CalendarDays className="w-4 h-4 flex-none" aria-hidden="true" /> <span className="truncate">Next: {upcoming}</span>
                      </p>
                    )}
                    <div className="mt-auto pt-4 flex items-center justify-between gap-2">
                      <p className="text-xs text-gray-500 flex items-center gap-3">
                        <span className="inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" aria-hidden="true" /> {p.event_count ?? 0} events</span>
                        {!!p.tickets_sold && <span className="inline-flex items-center gap-1"><Ticket className="w-3.5 h-3.5" aria-hidden="true" /> {compact(p.tickets_sold)} sold</span>}
                      </p>
                      {user?.id !== p.user_id && <FollowToggle targetType="promoter" targetId={p.id} initialFollowing={followed.has(p.id)} signedIn={!!user} loginRedirect="/promoters" />}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <aside className="rounded-2xl bg-zinc-900 text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-4">
            <span className="w-12 h-12 rounded-xl bg-emerald-600 grid place-items-center flex-none" aria-hidden="true"><Megaphone className="w-6 h-6" /></span>
            <div className="flex-1">
              <p className="font-bold text-lg">Run events?</p>
              <p className="text-white/70 text-sm">Get found by artists, venues and fans. Sell tickets and track your bookings on GRID.</p>
            </div>
            <Link href="/promoters/join" className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full font-bold bg-white text-zinc-900 hover:bg-emerald-50">Create promoter profile <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
          </aside>
        </main>
      </div>
    </div>
  );
}
