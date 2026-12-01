import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, CalendarDays, Megaphone, Mic2, Search, Users } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import FollowToggle from "@/components/follow/FollowToggle";

export const dynamic = "force-dynamic";
export const metadata = { title: "Following | GRID", description: "Everyone you follow on GRID: people, artists, promoters and venues." };

type Card = { id: string; name: string; sub: string | null; avatar: string | null; href: string | null; type: "user" | "artist" | "promoter" | "venue"; events?: EventRow[] };
type EventRow = { id: string; title: string; start_date: string | null; organizer_id: string };

const TABS = [
  { id: "all", label: "All" },
  { id: "user", label: "People" },
  { id: "artist", label: "Artists" },
  { id: "promoter", label: "Promoters" },
  { id: "venue", label: "Venues" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const SECTION: Record<Card["type"], { title: string; Icon: typeof Users }> = {
  user: { title: "People", Icon: Users },
  artist: { title: "Artists", Icon: Mic2 },
  promoter: { title: "Promoters", Icon: Megaphone },
  venue: { title: "Venues", Icon: Building2 },
};

const date = (v: string | null) => (v ? new Date(v).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "TBC");
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "G";

export default async function FollowingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/following");
  const sp = await searchParams;
  const tab: TabId = TABS.some((t) => t.id === sp.tab) ? (sp.tab as TabId) : "all";

  const { data: rows } = await supabase.from("follows").select("target_type, target_id, created_at").eq("follower_id", user.id).order("created_at", { ascending: false }).limit(500);
  const ids = (t: string) => (rows ?? []).filter((r) => r.target_type === t).map((r) => r.target_id as string);
  const userIds = ids("user"), artistIds = ids("artist"), promoterIds = ids("promoter"), venueIds = ids("venue");

  const [people, artists, promoters, venues] = await Promise.all([
    userIds.length ? supabase.from("profiles").select("id, full_name, username, avatar_url, city, genre, headline").in("id", userIds) : Promise.resolve({ data: [] }),
    artistIds.length ? supabase.from("artists").select("id, slug, name, avatar_url, city, genre").in("id", artistIds) : Promise.resolve({ data: [] }),
    promoterIds.length ? supabase.from("promoters").select("id, user_id, display_name, bio, city, slug").in("id", promoterIds) : Promise.resolve({ data: [] }),
    venueIds.length ? supabase.from("venues").select("id, name, slug, city, image, hero_image").in("id", venueIds) : Promise.resolve({ data: [] }),
  ]);

  // Upcoming events from the promoters you follow (up to 3 each).
  const organizerIds = ((promoters.data ?? []) as { user_id: string | null }[]).map((p) => p.user_id).filter(Boolean) as string[];
  const eventsBy: Record<string, EventRow[]> = {};
  if (organizerIds.length) {
    const { data: evs } = await supabase.from("events").select("id, title, start_date, organizer_id").in("organizer_id", organizerIds).eq("status", "published").gte("start_date", new Date().toISOString()).order("start_date", { ascending: true }).limit(60);
    for (const e of (evs ?? []) as EventRow[]) {
      const list = (eventsBy[e.organizer_id] ??= []);
      if (list.length < 3) list.push(e);
    }
  }

  // Keep the order they were followed in (newest first).
  const order = new Map((rows ?? []).map((r, i) => [`${r.target_type}:${r.target_id}`, i]));
  const sort = (t: string) => (a: Card, b: Card) => (order.get(`${t}:${a.id}`) ?? 0) - (order.get(`${t}:${b.id}`) ?? 0);

  type P = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; city: string | null; genre: string | null; headline: string | null };
  type A = { id: string; slug: string | null; name: string | null; avatar_url: string | null; city: string | null; genre: string | null };
  type Pr = { id: string; user_id: string | null; display_name: string | null; bio: string | null; city: string | null; slug: string | null };
  type V = { id: string; name: string | null; slug: string | null; city: string | null; image: string | null; hero_image: string | null };

  const groups: Record<Card["type"], Card[]> = {
    user: ((people.data ?? []) as P[]).map((p) => ({ id: p.id, type: "user" as const, name: p.full_name || p.username || "GRID member", sub: p.headline || [p.genre, p.city].filter(Boolean).join(" · ") || null, avatar: p.avatar_url, href: p.username ? `/u/${p.username}` : null })).sort(sort("user")),
    artist: ((artists.data ?? []) as A[]).map((a) => ({ id: a.id, type: "artist" as const, name: a.name || "Artist", sub: [a.genre, a.city].filter(Boolean).join(" · ") || null, avatar: a.avatar_url, href: `/artists/${a.slug || a.id}` })).sort(sort("artist")),
    promoter: ((promoters.data ?? []) as Pr[]).map((p) => ({ id: p.id, type: "promoter" as const, name: p.display_name || "Promoter", sub: p.city, avatar: null, href: p.user_id ? `/organizers/${p.user_id}` : null, events: p.user_id ? eventsBy[p.user_id] ?? [] : [] })).sort(sort("promoter")),
    venue: ((venues.data ?? []) as V[]).map((v) => ({ id: v.id, type: "venue" as const, name: v.name || "Venue", sub: v.city, avatar: v.image || v.hero_image, href: v.slug ? `/venue/${v.slug}` : null })).sort(sort("venue")),
  };
  const counts = { all: 0, user: groups.user.length, artist: groups.artist.length, promoter: groups.promoter.length, venue: groups.venue.length };
  counts.all = counts.user + counts.artist + counts.promoter + counts.venue;
  const shown = (["user", "artist", "promoter", "venue"] as const).filter((t) => (tab === "all" || tab === t) && groups[t].length);

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block">
          <Sidebar />
        </aside>
        <main className="col-span-12 lg:col-span-9 space-y-6 min-w-0">
          <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-200 inline-flex items-center gap-1.5"><Users className="w-4 h-4" aria-hidden="true" /> Your network</p>
            <h1 className="text-3xl sm:text-4xl font-bold mt-2">Following</h1>
            <p className="text-emerald-50/90 mt-2 max-w-2xl">
              {counts.all === 0 ? "People, artists, promoters and venues you follow show up here." : `You follow ${counts.all} ${counts.all === 1 ? "account" : "accounts"}. Their posts, releases and events appear in your feed.`}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/network" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50"><Search className="w-4 h-4" aria-hidden="true" /> Find people</Link>
              <Link href="/connections" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold border border-white/60 hover:bg-white/10">Your followers</Link>
            </div>
          </section>

          {counts.all > 0 && (
            <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter who you follow">
              {TABS.map((t) => (
                <Link key={t.id} href={t.id === "all" ? "/following" : `/following?tab=${t.id}`} aria-current={tab === t.id ? "page" : undefined} className={`flex-none px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${tab === t.id ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`}>
                  {t.label} <span className={tab === t.id ? "text-emerald-100" : "text-gray-400"}>{counts[t.id]}</span>
                </Link>
              ))}
            </nav>
          )}

          {counts.all === 0 || shown.length === 0 ? (
            <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 sm:p-12 text-center shadow-sm">
              <span className="w-12 h-12 mx-auto rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Users className="w-6 h-6" /></span>
              <p className="font-bold text-gray-900 dark:text-white mt-3">{counts.all === 0 ? "You aren't following anyone yet" : "Nothing here yet"}</p>
              <p className="text-sm text-gray-500 mt-1">Follow people and places to fill your feed with music, gigs and collabs.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Link href="/network" className="px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Find people</Link>
                <Link href="/discover/artists" className="px-5 py-2.5 rounded-full text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">Browse artists</Link>
                <Link href="/promoters" className="px-5 py-2.5 rounded-full text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">Browse promoters</Link>
              </div>
            </section>
          ) : (
            shown.map((t) => {
              const { title, Icon } = SECTION[t];
              return (
                <section key={t} aria-labelledby={`h-${t}`}>
                  <h2 id={`h-${t}`} className="text-lg font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2"><Icon className="w-5 h-5 text-emerald-600" aria-hidden="true" /> {title} <span className="text-sm font-semibold text-gray-400">{groups[t].length}</span></h2>
                  <ul className="grid sm:grid-cols-2 gap-3">
                    {groups[t].map((c) => (
                      <li key={c.id} className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-4 shadow-sm hover:border-emerald-400 transition-colors">
                        <div className="flex items-center gap-3">
                          {c.avatar ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={c.avatar} alt="" className={`w-12 h-12 flex-none object-cover ${t === "venue" ? "rounded-xl" : "rounded-full"}`} />
                          ) : (
                            <span aria-hidden="true" className={`w-12 h-12 flex-none grid place-items-center bg-emerald-700 text-white font-bold ${t === "venue" ? "rounded-xl" : "rounded-full"}`}>{initials(c.name)}</span>
                          )}
                          <div className="min-w-0 flex-1">
                            {c.href ? <Link href={c.href} className="block font-semibold text-gray-900 dark:text-white truncate hover:text-emerald-700 dark:hover:text-emerald-400">{c.name}</Link> : <p className="font-semibold text-gray-900 dark:text-white truncate">{c.name}</p>}
                            {c.sub && <p className="text-sm text-gray-500 truncate">{c.sub}</p>}
                          </div>
                          <FollowToggle targetType={c.type} targetId={c.id} initialFollowing />
                        </div>
                        {!!c.events?.length && (
                          <div className="mt-3 pt-3 border-t border-gray-100 dark:border-zinc-800">
                            <p className="text-[11px] font-bold uppercase tracking-widest text-gray-500 mb-1.5 flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" aria-hidden="true" /> Upcoming</p>
                            <ul className="space-y-1">
                              {c.events.map((e) => (
                                <li key={e.id}>
                                  <Link href={`/event/${e.id}`} className="text-sm text-gray-700 dark:text-gray-300 hover:text-emerald-700 dark:hover:text-emerald-400">
                                    <span className="text-gray-500">{date(e.start_date)}</span> · {e.title}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}

          {counts.all > 0 && (
            <Link href="/discover" className="flex items-center justify-between gap-3 rounded-2xl bg-zinc-900 text-white p-5 hover:bg-zinc-800">
              <span><span className="block font-bold">Find more to follow</span><span className="text-sm text-white/70">Artists, venues, promoters, festivals and labels.</span></span>
              <ArrowRight className="w-5 h-5 flex-none" aria-hidden="true" />
            </Link>
          )}
        </main>
      </div>
    </div>
  );
}
