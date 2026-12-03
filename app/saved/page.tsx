import Link from "next/link";
import { redirect } from "next/navigation";
import { Bookmark, CalendarDays, MessageCircle, Music2 } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import UnsaveButton from "./UnsaveButton";
import { createAdminClient } from "@/lib/supabase/admin";
import { conditionLabel } from "@/lib/gear/catalog";
import RemoveAlert from "./RemoveAlert";

export const dynamic = "force-dynamic";
export const metadata = { title: "Saved items | GRID", description: "Posts, events and gear you saved on GRID." };

type Post = { id: string; author_id: string; body: string | null; image_url: string | null; audio_title: string | null; created_at: string };
type SavedEvent = { event_id: string; created_at: string; events: { id: string; title: string; start_date: string | null; hero_image: string | null } | null };

const when = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "Date TBC");

export default async function SavedPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/saved");
  const sp = await searchParams;
  const tab = sp.tab === "events" ? "events" : sp.tab === "gear" ? "gear" : "posts";
  // Saved gear (price-drop alerts) and "Alert me" searches.
  const admin = createAdminClient();
  const [savesRes, alertsRes] = await Promise.all([
    admin.from("marketplace_saves").select("listing_id, saved_price_pence, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
    admin.from("marketplace_saved_searches").select("id, label, created_at, last_alert_at").eq("user_id", user.id).eq("active", true).order("created_at", { ascending: false }),
  ]);
  const saveRows = savesRes.data ?? [];
  const { data: gearRows } = saveRows.length ? await admin.from("marketplace_listings").select("id, title, price_pence, condition, status, quantity, cover_url").in("id", saveRows.map((r) => r.listing_id)) : { data: [] };
  const gearById = new Map((gearRows ?? []).map((g) => [g.id as string, g]));
  const savedGear = saveRows.map((r) => ({ ...r, g: gearById.get(r.listing_id) })).filter((r) => r.g && r.g.status !== "deleted");
  const alerts = alertsRes.data ?? [];
  const money = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

  const [savedPostsRes, eventsRes] = await Promise.all([
    supabase.from("saved_posts").select("post_id, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("saved_events").select("event_id, created_at, events(id, title, start_date, hero_image)").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
  ]);
  const postsReady = !savedPostsRes.error;
  const ids = (savedPostsRes.data ?? []).map((r) => r.post_id as string);
  const { data: postRows } = ids.length ? await supabase.from("posts").select("id, author_id, body, image_url, audio_title, created_at").in("id", ids) : { data: [] };
  const byId = new Map(((postRows ?? []) as Post[]).map((p) => [p.id, p]));
  const posts = ids.map((id) => byId.get(id)).filter(Boolean) as Post[];
  const authorIds = [...new Set(posts.map((p) => p.author_id))];
  const { data: people } = authorIds.length ? await supabase.from("profiles").select("id, full_name, username").in("id", authorIds) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, { name: (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username) || "GRID member", username: p.username as string | null }]));
  const events = ((eventsRes.data ?? []) as unknown as SavedEvent[]).filter((e) => e.events);

  const chip = (on: boolean) => `px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`;
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block">
          <Sidebar />
        </aside>
        <main className="col-span-12 lg:col-span-9 space-y-5 min-w-0">
          <section className={`${card} p-6`}>
            <h1 className="font-bold text-gray-900 dark:text-white text-2xl flex items-center gap-2"><Bookmark className="w-6 h-6 text-emerald-600" aria-hidden="true" /> Saved items</h1>
            <p className="text-sm text-gray-500 mt-1">Posts, events and gear you saved to come back to. Only you can see this list.</p>
            <nav className="mt-4 flex gap-2" aria-label="Saved items">
              <Link href="/saved" aria-current={tab === "posts" ? "page" : undefined} className={chip(tab === "posts")}>Posts <span className={tab === "posts" ? "text-emerald-100" : "text-gray-400"}>{posts.length}</span></Link>
              <Link href="/saved?tab=events" aria-current={tab === "events" ? "page" : undefined} className={chip(tab === "events")}>Events <span className={tab === "events" ? "text-emerald-100" : "text-gray-400"}>{events.length}</span></Link>
              <Link href="/saved?tab=gear" aria-current={tab === "gear" ? "page" : undefined} className={chip(tab === "gear")}>Gear <span className={tab === "gear" ? "text-emerald-100" : "text-gray-400"}>{savedGear.length}</span></Link>
            </nav>
          </section>

          {tab === "gear" ? (
            <>
              <section className={`${card} p-5`} aria-label="Saved gear">
                <h2 className="font-bold text-gray-900 dark:text-white">Saved gear</h2>
                <p className="text-xs text-gray-500">We&apos;ll tell you if the price drops.</p>
                {savedGear.length === 0 ? (
                  <p className="mt-3 text-sm text-gray-500">Tap the heart on any gear to save it. <Link href="/marketplace" className="font-semibold text-emerald-700 underline">Browse gear</Link></p>
                ) : (
                  <ul className="mt-3 grid sm:grid-cols-2 gap-3">
                    {savedGear.map(({ g, saved_price_pence }) => {
                      const sold = !g || g.status !== "active" || (g.quantity ?? 0) < 1;
                      const dropped = g && saved_price_pence && g.price_pence < saved_price_pence;
                      return (
                        <li key={g!.id}>
                          <Link href={`/marketplace/gear/${g!.id}`} className="flex gap-3 rounded-xl border border-gray-200 dark:border-zinc-800 p-2.5 hover:border-emerald-400">
                            {g!.cover_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={g!.cover_url} alt="" className="w-16 h-16 rounded-lg object-cover flex-none" />
                            ) : <span className="w-16 h-16 rounded-lg bg-zinc-800 flex-none" aria-hidden="true" />}
                            <span className="min-w-0">
                              <span className="block text-sm font-bold text-gray-900 dark:text-white line-clamp-2">{g!.title}</span>
                              <span className="block text-sm font-bold text-gray-900 dark:text-white">{money(g!.price_pence)} {dropped && <span className="text-xs font-normal line-through text-gray-400">{money(saved_price_pence!)}</span>}</span>
                              <span className="block text-xs">{sold ? <span className="text-gray-500">Sold or unavailable</span> : dropped ? <span className="font-semibold text-emerald-700 dark:text-emerald-400">Price dropped since you saved it</span> : <span className="text-gray-500">{conditionLabel(g!.condition)}</span>}</span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
              <section className={`${card} p-5`} aria-label="Gear alerts">
                <h2 className="font-bold text-gray-900 dark:text-white">Gear alerts</h2>
                <p className="text-xs text-gray-500">We email you when new gear matches. Set one up with “Alert me” on the Marketplace.</p>
                {alerts.length === 0 ? <p className="mt-3 text-sm text-gray-500">No alerts yet.</p> : (
                  <ul className="mt-3 divide-y divide-gray-100 dark:divide-zinc-800">
                    {alerts.map((a) => (
                      <li key={a.id} className="py-2.5 flex items-center gap-3">
                        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900 dark:text-white">{a.label}</span><span className="block text-xs text-gray-500">{a.last_alert_at ? `Last match ${new Date(a.last_alert_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "No matches yet"}</span></span>
                        <RemoveAlert id={a.id} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : tab === "posts" ? (
            !postsReady ? (
              <p className={`${card} p-8 text-center text-gray-600 dark:text-gray-400`}>Saving posts is being set up. Please check back soon.</p>
            ) : posts.length === 0 ? (
              <section className={`${card} p-8 sm:p-12 text-center`}>
                <span className="w-12 h-12 mx-auto rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Bookmark className="w-6 h-6" /></span>
                <p className="font-bold text-gray-900 dark:text-white mt-3">No saved posts yet</p>
                <p className="text-sm text-gray-500 mt-1">Tap ⋯ on any post in your feed and choose “Save for later”.</p>
                <Link href="/home" className="mt-4 inline-block px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Go to your feed</Link>
              </section>
            ) : (
              <ul className="space-y-3">
                {posts.map((p) => {
                  const a = names.get(p.author_id);
                  return (
                    <li key={p.id} className={`${card} p-4 flex gap-3`}>
                      {p.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.image_url} alt="" className="w-16 h-16 rounded-xl object-cover flex-none" />
                      ) : (
                        <span className="w-16 h-16 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center flex-none" aria-hidden="true">
                          {p.audio_title ? <Music2 className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">
                          {a?.username ? <Link href={`/u/${a.username}`} className="font-semibold text-gray-800 dark:text-gray-200 hover:text-emerald-700">{a.name}</Link> : <span className="font-semibold text-gray-800 dark:text-gray-200">{a?.name ?? "GRID member"}</span>}
                          {" · "}{new Date(p.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                        </p>
                        <Link href={`/post/${p.id}`} className="block mt-1 text-sm text-gray-800 dark:text-gray-200 line-clamp-2 hover:text-emerald-700 dark:hover:text-emerald-400">{p.body || p.audio_title || "View post"}</Link>
                      </div>
                      <UnsaveButton postId={p.id} />
                    </li>
                  );
                })}
              </ul>
            )
          ) : events.length === 0 ? (
            <section className={`${card} p-8 sm:p-12 text-center`}>
              <span className="w-12 h-12 mx-auto rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><CalendarDays className="w-6 h-6" /></span>
              <p className="font-bold text-gray-900 dark:text-white mt-3">No saved events yet</p>
              <p className="text-sm text-gray-500 mt-1">Save events you like and they&apos;ll wait for you here.</p>
              <Link href="/events" className="mt-4 inline-block px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Browse events</Link>
            </section>
          ) : (
            <ul className="grid sm:grid-cols-2 gap-3">
              {events.map((e) => (
                <li key={e.event_id}>
                  <Link href={`/events/${e.events!.id}`} className={`${card} flex gap-3 p-3 hover:border-emerald-400 transition-colors`}>
                    {e.events!.hero_image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={e.events!.hero_image} alt="" className="w-20 h-20 rounded-xl object-cover flex-none" />
                    ) : (
                      <span className="w-20 h-20 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 grid place-items-center flex-none" aria-hidden="true"><CalendarDays className="w-7 h-7" /></span>
                    )}
                    <span className="min-w-0">
                      <span className="block text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{when(e.events!.start_date)}</span>
                      <span className="block font-semibold text-gray-900 dark:text-white line-clamp-2">{e.events!.title}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>
    </div>
  );
}
