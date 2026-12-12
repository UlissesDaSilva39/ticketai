import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { BadgeCheck, CalendarDays, Check, Crown, Eye, Headphones, MessageCircle, MessageSquareQuote, MoreHorizontal, Music2, Pencil, Rocket, ShieldCheck, ShoppingBag, Stamp, Star, Users } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { PUBLIC_PROFILE_COLUMNS } from "@/lib/db/public-columns";
import { createAdminClient } from "@/lib/supabase/admin";
import { EventCard } from "@/components/EventCard";
import FriendButton from "@/components/FriendButton";
import FollowButton from "@/components/FollowButton";
import MessageButton from "@/components/MessageButton";
import BlockButton from "@/components/privacy/BlockButton";
import ReportButton from "@/components/privacy/ReportButton";
import CoffeeButton from "@/components/coins/CoffeeButton";
import SupportCard from "@/components/support/SupportCard";
import PromoteButton from "@/components/promote/PromoteButton";
import { ShareButtons } from "@/components/epk/Actions";
import { PlayCover } from "@/components/remix/bits";
import { blockBetween } from "@/lib/privacy/blocks";
import { musicRoleLabels } from "@/lib/music-roles";
import { openToLabels } from "@/lib/open-to";
import { gbp } from "@/lib/posts/shop";
import MyPromotions from "@/components/promote/MyPromotions";
import { myPromotions } from "@/lib/promote/server";
import { profileExtras, publicName, publicProfile, similarFor } from "@/lib/profile/server";
import type { Event } from "@/lib/types";
import ReviewsSection from "@/components/reviews/ReviewsSection";
import { loadSpace, type Space } from "@/lib/profile/space-server";
import { themeOf } from "@/lib/profile/space-core";
import CustomiseSpace from "@/components/profile/space/CustomiseSpace";
import Wall from "@/components/profile/space/Wall";

export const dynamic = "force-dynamic";

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const label = "text-xs font-bold uppercase tracking-wider text-gray-500";
const h2 = "font-bold text-gray-900 dark:text-white flex items-center gap-2";
const btn = "inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors";
const btn2 = "inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-colors";
const ago = (iso: string) => { const d = new Date(iso); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };

async function findProfile(username: string) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.from("profiles").select(PUBLIC_PROFILE_COLUMNS).ilike("username", username).maybeSingle();
  return data;
}

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  // Same shared copy the page uses, so the title costs no extra database work.
  const p = (await publicProfile(username))?.profile;
  if (!p) return { title: "Profile" };
  const name = publicName(p);
  const desc = (p.headline || p.bio || `${name} on GRID`).slice(0, 160);
  return { title: `${name} (@${p.username})`, description: desc, openGraph: { title: `${name} on GRID`, description: desc, images: p.avatar_url ? [p.avatar_url] : undefined } };
}

export default async function PublicProfilePage({ params, searchParams }: { params: Promise<{ username: string }>; searchParams: Promise<{ view?: string }> }) {
  const { username } = await params;
  const { view } = await searchParams;
  const supabase = await createServerSupabase();
  // Who's looking, and the shared public copy of the profile, at the same time.
  const [{ data: { user } }, shared] = await Promise.all([supabase.auth.getUser(), publicProfile(username)]);
  // Not in the shared copy (missing or private): look it up fresh, so owners still see their private profile.
  // Owners always get their own profile fresh, so their edits show at once.
  const profile = shared?.profile && shared.profile.id !== user?.id ? shared.profile : user ? await findProfile(username) : null;

  // Private profiles are only visible to their owner.
  if (!profile || (!profile.is_public && profile.id !== user?.id)) return notFound();
  const isMe = user?.id === profile.id;
  // The owner can look at their profile exactly as visitors see it.
  const ownerTools = isMe && view !== "visitor";
  const name = publicName(profile);

  const visitor = user && !isMe ? user.id : null;
  // Owners get everything fresh (their stats and tools); visitors use the shared copy plus their own checks.
  const extrasFor = async () => {
    if (isMe || !shared) return profileExtras({ ...profile }, ownerTools ? user!.id : visitor);
    return { ...shared.x, similar: await similarFor(shared.x.similar, visitor) };
  };

  // Blocks, follow/friend state, roles and events: all at the same time.
  const [block, { data: rolesRow }, x, followRow, friendRow, interestRes, space] = await Promise.all([
    // Someone who blocked you is hidden from you; someone you blocked shows an Unblock button.
    visitor ? blockBetween(visitor, profile.id) : Promise.resolve(null),
    supabase.from("profiles").select("music_roles").eq("id", profile.id).maybeSingle(),
    extrasFor(),
    visitor ? supabase.from("follows").select("id").eq("follower_id", visitor).eq("target_id", profile.id).maybeSingle() : Promise.resolve({ data: null }),
    visitor ? supabase.from("friendships").select("status, user_id").or("and(user_id.eq." + visitor + ",friend_id.eq." + profile.id + "),and(user_id.eq." + profile.id + ",friend_id.eq." + visitor + ")").maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("event_interest").select("event_id, status").eq("user_id", profile.id),
    // "My space": theme, status, profile song, Top 8 and Wall (defaults if it isn't set up yet).
    loadSpace(profile.id, user?.id ?? null, ownerTools).catch((): Space => ({ theme: "grid", status: null, wallOn: true, song: null, top8: [], wall: [], options: null })),
  ]);
  if (block === "blocked_me") return notFound();
  // If you blocked them, their EPK sections (music, services) stay hidden, as before.
  if (block) x.epk = null;

  // Record the visit for "Who viewed your profile" (logged-in visitors only, once per viewer per day),
  // after the page is sent so the visitor doesn't wait for it.
  if (visitor) {
    const viewedId = profile.id;
    after(async () => {
      const { error } = await createAdminClient()
        .from("profile_views")
        .upsert({ viewer_id: visitor, viewed_id: viewedId }, { onConflict: "viewer_id,viewed_id,viewed_on", ignoreDuplicates: true });
      if (error) console.error("[profile_views]", error.message);
    });
  }
  const roleBadges = musicRoleLabels((rolesRow as { music_roles?: string[] } | null)?.music_roles);
  const openTo = openToLabels(profile.open_to as string[] | null);
  const e = x.epk;
  const o = ownerTools ? x.owner : null;
  const friendship = friendRow.data ? ((friendRow.data as { status: string; user_id: string }).status === "pending" && (friendRow.data as { user_id: string }).user_id !== user?.id ? null : (friendRow.data as { status: string }).status) : null;

  const interest = interestRes.data ?? [];
  const goingIds = interest.filter((i) => i.status === "going").map((i) => i.event_id);
  const interestedIds = interest.filter((i) => i.status === "interested").map((i) => i.event_id);
  let events: Event[] = [];
  if (goingIds.length + interestedIds.length > 0) {
    const { data: ev } = await supabase.from("events").select("*").in("id", [...goingIds, ...interestedIds]);
    events = (ev as Event[]) || [];
  }
  // Owners see what they're promoting right now (or a prompt to Boost).
  const promos = ownerTools ? await myPromotions(user!.id).catch(() => []) : [];
  const backstageFrom = x.tiers.length ? x.tiers[0].pricePence : null;
  const book = e?.services.find((s) => s.fromPence === e.fromPence) ?? e?.services[0];
  const first = name.split(" ")[0];
  const stats = [
    { v: (e?.stats.followers ?? 0).toLocaleString("en-GB"), l: "followers" },
    { v: x.following.toLocaleString("en-GB"), l: "following" },
    e?.stats.rating ? { v: `${e.stats.rating.toFixed(1)} ★`, l: `(${e.stats.reviews})` } : null,
    e?.stats.gigs ? { v: String(e.stats.gigs), l: "gigs on GRID" } : null,
  ].filter(Boolean) as { v: string; l: string }[];
  const tabs = [
    x.posts.length && ["posts", "Posts"], e?.tracks.length && ["music", "Music"], e?.services.length && ["hire", "Hire"],
    x.shop.length && ["shop", "Shop"], (events.length || e?.upcoming.length) && ["events", "Events"], ["about", "About"],
  ].filter(Boolean) as [string, string][];
  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const theme = themeOf(space.theme);
  const showSpace = block !== "i_blocked";

  return (
    <div className={`${theme.page} dark:bg-black min-h-[calc(100vh-56px)]`} data-theme-space={theme.id}>
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <main className="col-span-12 lg:col-span-8 space-y-4 min-w-0">
          {ownerTools && <MyPromotions items={promos} />}
          {isMe && view === "visitor" && <p className="rounded-lg bg-sky-50 dark:bg-sky-900/20 text-sky-900 dark:text-sky-200 px-4 py-2 text-sm" role="status">This is how visitors see your profile. <Link href={`/u/${profile.username}`} className="font-bold underline">Back to your view</Link></p>}
          <section className={card} data-testid="profile-hero">
            <div className="relative">
              {profile.cover_image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.cover_image} alt="" className="h-40 w-full object-cover rounded-t-xl" />
              ) : <div className={`h-40 rounded-t-xl ${theme.cover}`} data-testid="profile-cover" />}
              {ownerTools && space.options && (
                <div className="absolute top-3 right-3">
                  <CustomiseSpace init={{ theme: theme.id, status: space.status, songId: space.song?.id ?? null, top8: space.top8, wallOn: space.wallOn }} songs={space.options.songs} people={space.options.people} />
                </div>
              )}
            </div>
            <div className="px-5 sm:px-6 pb-5 -mt-16">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatar_url} alt={name} className="h-32 w-32 rounded-full object-cover ring-4 ring-white dark:ring-zinc-900 bg-white" />
              ) : <div className="grid h-32 w-32 place-items-center rounded-full bg-emerald-800 text-4xl font-bold text-white ring-4 ring-white dark:ring-zinc-900">{initials}</div>}
              <h1 className="mt-3 text-3xl font-bold text-gray-900 dark:text-white flex flex-wrap items-center gap-2 break-words" data-testid="profile-name">{name}{e?.pro && <><BadgeCheck className="w-6 h-6 text-emerald-600 shrink-0" aria-hidden="true" /><span className="text-[10px] font-bold rounded bg-amber-100 text-amber-800 px-1.5 py-0.5">PRO</span></>}</h1>
              <p className="text-sm text-gray-600 dark:text-gray-400">{[`@${profile.username}`, profile.headline, profile.city].filter(Boolean).join(" · ")}</p>
              {(roleBadges.length > 0 || openTo.length > 0) && (
                <ul aria-label="Roles and availability" className="mt-2 flex flex-wrap gap-1.5">
                  {roleBadges.map((r) => <li key={r.value} className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">{r.label}</li>)}
                  {openTo.map((t) => <li key={t.value} className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-50 dark:bg-sky-900/30 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800">{t.label}</li>)}
                </ul>
              )}
              {ownerTools && roleBadges.length === 0 && <p className="mt-2 text-sm"><Link href="/profile/edit" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">+ Add your roles</Link> <span className="text-gray-500">(artist, producer, DJ, songwriter…)</span></p>}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm" data-testid="profile-stats">{stats.map((s) => <span key={s.l}><b className="text-gray-900 dark:text-white">{s.v}</b> <span className="text-gray-500">{s.l}</span></span>)}</div>

              {showSpace && space.status && <p className={`mt-3 rounded-lg px-3 py-2 text-sm italic flex items-start gap-2 ${theme.soft}`} data-testid="profile-status"><MessageSquareQuote className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />&ldquo;{space.status}&rdquo;</p>}
              {showSpace && space.song && (
                <div className="mt-3 rounded-xl bg-zinc-950 text-white px-3 py-2.5 flex items-center gap-3" data-testid="profile-song">
                  <PlayCover id={`song-${space.song.id}`} url={space.song.audio} label={`Play ${space.song.title}`} size="w-11 h-11" round="rounded-full" />
                  <span className="min-w-0 flex-1"><span className="block text-[10px] font-bold tracking-widest text-gray-400">PROFILE SONG</span><b className="block truncate">{space.song.title}</b></span>
                  <Link href={`/post/${space.song.id}`} className="text-xs font-bold text-gray-300 hover:text-white"><Music2 className="w-4 h-4 inline" aria-hidden="true" /> Open</Link>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2" data-testid="profile-actions">
                {block === "i_blocked" ? (
                  <><p className="text-sm text-gray-600 dark:text-gray-400">You blocked this account. You can&apos;t message or connect with each other.</p><BlockButton userId={profile.id} name={name} blocked /></>
                ) : ownerTools ? (
                  <>
                    <Link href="/profile/edit" className={btn}><Pencil className="w-4 h-4" aria-hidden="true" />Edit profile</Link>
                    <Link href={`/u/${profile.username}?view=visitor`} className={btn2}><Eye className="w-4 h-4" aria-hidden="true" />View as visitor</Link>
                    <Link href="/epk" className={btn2}><Stamp className="w-4 h-4" aria-hidden="true" />My EPK</Link>
                    <Link href="/epk#press-edit" className={btn2} data-testid="profile-edit-epk"><Pencil className="w-4 h-4" aria-hidden="true" />Edit press kit</Link>
                  </>
                ) : (
                  <>
                    <FollowButton targetType="user" targetId={profile.id} initialFollowing={!!followRow.data} initialCount={e?.stats.followers ?? 0} signedIn={!!user} variant="grid" />
                    {user ? <MessageButton otherUserId={profile.id} /> : <Link href={`/login?redirect=/u/${profile.username}`} className={btn2}><MessageCircle className="w-4 h-4" aria-hidden="true" />Message</Link>}
                    {book && <Link href={`/services/${book.id}`} className={btn2} data-testid="profile-hire"><CalendarDays className="w-4 h-4" aria-hidden="true" />Hire{e?.fromPence ? ` · from ${gbp(e.fromPence)}` : ""}</Link>}
                    {backstageFrom !== null && <Link href={`/backstage/${profile.username}`} className={btn2}><Crown className="w-4 h-4" aria-hidden="true" />Backstage · {gbp(backstageFrom)}/mo</Link>}
                    {user && <CoffeeButton creatorId={profile.id} creatorName={name} targetType="profile" targetId={profile.id} signedIn className={btn2} />}
                    {user && !isMe && (
                      <details className="relative">
                        <summary className="list-none cursor-pointer rounded-full border border-gray-300 dark:border-zinc-700 p-2 text-gray-700 dark:text-gray-300" aria-label="More options"><MoreHorizontal className="w-4 h-4" aria-hidden="true" /></summary>
                        <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 shadow-lg space-y-2">
                          <span className="block [&_button]:w-full [&_button]:justify-center [&_button]:!bg-emerald-600 hover:[&_button]:!bg-emerald-700 [&_button]:!text-white [&_button]:!text-sm [&_button]:!font-bold [&_button]:!py-2"><FriendButton friendId={profile.id} initialStatus={friendship} /></span>
                          <BlockButton userId={profile.id} name={name} blocked={false} />
                          <ReportButton targetType="profile" targetId={profile.id} what="this profile" />
                        </div>
                      </details>
                    )}
                  </>
                )}
              </div>
            </div>
            {tabs.length > 1 && <nav aria-label="Profile sections" className="border-t border-gray-100 dark:border-zinc-800 px-5 sm:px-6 flex gap-5 overflow-x-auto text-sm font-bold text-gray-500">{tabs.map(([id, t]) => <a key={id} href={`#${id}`} className="py-3 whitespace-nowrap hover:text-emerald-700">{t}</a>)}</nav>}
          </section>

          {e && e.tracks.length > 0 && (
            <section id="music" className={`${card} p-5 scroll-mt-20`} data-testid="profile-music">
              <h2 className={h2}><Headphones className="w-5 h-5 text-emerald-600" aria-hidden="true" />Music</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
                {e.tracks.slice(0, 6).map((t) => (
                  <div key={`${t.kind}-${t.id}`} className="mt-3 flex items-center gap-3">
                    <PlayCover id={t.id} url={t.audio} label={t.title} size="w-10 h-10" />
                    <span className="flex-1 min-w-0 text-sm"><b className="block truncate text-gray-900 dark:text-white">{t.title}</b>{t.note && <span className="text-xs text-gray-500">{t.note}</span>}</span>
                    {t.action && t.href && <Link href={t.href} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">{t.action}</Link>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {x.shop.length > 0 && (
            <section id="shop" className={`${card} p-5 scroll-mt-20`} data-testid="profile-shop">
              <h2 className={h2}><ShoppingBag className="w-5 h-5 text-emerald-600" aria-hidden="true" />Shop</h2>
              <div className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-3">
                {x.shop.map((i) => (
                  <Link key={i.id} href={i.kind === "gear" ? `/marketplace/gear/${i.id}` : "/marketplace"} className="group">
                    {i.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={i.cover} alt="" loading="lazy" className="aspect-square w-full rounded-lg object-cover bg-gray-100" />
                    ) : <span className="aspect-square w-full rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-800 grid place-items-center text-white"><ShoppingBag className="w-6 h-6" aria-hidden="true" /></span>}
                    <b className="mt-1 block text-sm text-gray-900 dark:text-white truncate group-hover:underline">{i.title}</b>
                    <span className="text-xs text-gray-500">{i.label}{i.pricePence !== null ? ` · ${i.priceFrom ? "from " : ""}${gbp(i.pricePence)}` : ""}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {showSpace && (space.top8.length > 0 || (ownerTools && space.options)) && (
            <section id="top8" className={`${card} p-5 scroll-mt-20`} data-testid="profile-top8">
              <h2 className={h2}><Users className={`w-5 h-5 ${theme.accent}`} aria-hidden="true" />{ownerTools ? "My" : `${first}'s`} Top 8</h2>
              {space.top8.length === 0 ? <p className="mt-2 text-sm text-gray-500">Show off your favourite artists and collaborators. Pick them in <b>Customise my space</b>.</p> : (
                <ul className="mt-3 grid grid-cols-4 gap-3">
                  {space.top8.map((p) => (
                    <li key={p.id}>
                      <Link href={p.username ? `/u/${p.username}` : "#"} className="group block text-center">
                        {p.avatar ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.avatar} alt="" className="mx-auto aspect-square w-full max-w-[84px] rounded-xl object-cover" />
                        ) : <span className={`mx-auto aspect-square w-full max-w-[84px] rounded-xl grid place-items-center text-2xl font-bold text-white ${theme.swatch}`} aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>}
                        <span className="mt-1 block truncate text-xs sm:text-sm text-gray-800 dark:text-gray-200 group-hover:underline">{p.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {showSpace && (space.wallOn || ownerTools) && <Wall ownerId={profile.id} first={first} posts={space.wall} isOwner={isMe} signedIn={!!user} canPost={!!user && space.wallOn} wallOn={space.wallOn} loginHref={`/login?redirect=/u/${profile.username}%23wall`} accent={theme.accent} />}

          {!o && !isMe && e && <p className={`${card} p-4 text-center text-sm text-gray-600 dark:text-gray-400`}>Booking? <Link href={`/epk/${profile.username}`} className="font-semibold text-emerald-700 dark:text-emerald-400 underline" data-testid="profile-see-epk">See {first}&apos;s EPK →</Link></p>}

          {block !== "i_blocked" && <div id="reviews" className="scroll-mt-20"><ReviewsSection personId={profile.id} ownerName={name} viewerId={user?.id ?? null} card={card} /></div>}

          <section id="posts" className={`${card} p-5 scroll-mt-20`} data-testid="profile-posts">
            <h2 className={h2}>Posts</h2>
            {x.posts.length === 0 ? <p className="mt-2 text-sm text-gray-500">{ownerTools ? <>Nothing posted yet. <Link href="/home" className="text-emerald-700 font-semibold">Share your first post</Link>.</> : "No posts yet."}</p> : x.posts.map((p) => (
              <Link key={p.id} href={`/post/${p.id}`} className="mt-3 block rounded-lg border border-gray-100 dark:border-zinc-800 p-3 text-sm hover:bg-gray-50 dark:hover:bg-zinc-800">
                <span className="flex items-center gap-2 text-xs text-gray-500">{p.badge && <span className="font-bold uppercase text-emerald-700 dark:text-emerald-400">{p.badge}</span>}{ago(p.createdAt)} · {p.likes} hype{p.likes === 1 ? "" : "s"} · {p.comments} comment{p.comments === 1 ? "" : "s"}</span>
                <span className="mt-1 block text-gray-800 dark:text-gray-200 line-clamp-3">{p.body || p.audioTitle || "Shared a post"}</span>
              </Link>
            ))}
          </section>

          {(events.length > 0 || (e?.upcoming.length ?? 0) > 0) && (
            <section id="events" className={`${card} p-5 scroll-mt-20`} data-testid="profile-events">
              <h2 className={h2}><CalendarDays className="w-5 h-5 text-emerald-600" aria-hidden="true" />Events</h2>
              {e && e.upcoming.length > 0 && <ul className="mt-3 space-y-2 text-sm">{e.upcoming.map((u) => <li key={u.id}><b className="text-gray-900 dark:text-white">{new Date(u.when).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short" })}</b> · {u.title}{u.where ? <span className="text-gray-500"> · {u.where}</span> : null} <Link href={u.href} className="text-emerald-700 dark:text-emerald-400 font-bold">{u.kind === "event" ? "Tickets" : "Join"}</Link></li>)}</ul>}
              {[["Going to", goingIds], ["Interested in", interestedIds]].map(([title, ids]) => (ids as string[]).length > 0 && (
                <div key={title as string} className="mt-4">
                  <p className={label}>{title as string}</p>
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {events.filter((ev) => (ids as string[]).includes(ev.id)).map((ev) => <EventCard key={ev.id} event={ev} artists={ev.artists || []} venue={ev.venue || null} promoter={ev.organizer ? { slug: ev.organizer.slug ?? "", name: ev.organizer.name ?? "" } : null} />)}
                  </div>
                </div>
              ))}
            </section>
          )}

          <section id="about" className={`${card} p-5 scroll-mt-20`} data-testid="profile-about">
            <h2 className={h2}>About</h2>
            {profile.bio ? <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-700 dark:text-gray-300">{profile.bio}</p> : <p className="mt-2 text-sm text-gray-500">{ownerTools ? <>No bio yet. <Link href="/profile/edit" className="text-emerald-700 font-semibold">Add one</Link>.</> : "No bio yet."}</p>}
            {profile.label && <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Label: {profile.label}</p>}
          </section>
        </main>

        <aside className="col-span-12 lg:col-span-4 space-y-4">
          {/* Visitors: buy them a coffee, and open their shop */}
          {!o && !isMe && block !== "i_blocked" && <SupportCard creatorId={profile.id} name={name} username={profile.username} signedIn={!!user} loginBack={`/u/${profile.username}`} />}
          {o && (
            <>
              <section className={`${card} p-5`} data-testid="profile-strength">
                <p className={label}>Profile strength</p>
                <div className="mt-2 flex items-center gap-3"><b className="text-3xl text-emerald-700 dark:text-emerald-400">{o.strength}%</b><div className="flex-1 h-2 rounded-full bg-gray-100 dark:bg-zinc-800" role="progressbar" aria-valuenow={o.strength} aria-valuemin={0} aria-valuemax={100} aria-label="Profile strength"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${o.strength}%` }} /></div></div>
                <ul className="mt-3 text-sm space-y-1.5">{o.checks.filter((c) => !c.done).slice(0, 5).map((c) => <li key={c.id}><Link href={c.href} className="flex gap-2 text-gray-900 dark:text-white hover:text-emerald-700"><span className="w-4 h-4 rounded-full border-2 border-gray-300 shrink-0" aria-hidden="true" />Add: {c.label.charAt(0).toLowerCase() + c.label.slice(1)}</Link></li>)}{o.strength === 100 && <li className="flex gap-2 text-gray-500"><Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />Everything&apos;s filled in</li>}</ul>
              </section>
              <section className={`${card} p-5`} data-testid="profile-insights">
                <p className={label}>Last 30 days</p>
                <div className="mt-2 grid grid-cols-3 text-center gap-2">
                  <div><b className="text-xl block text-gray-900 dark:text-white">{o.views30}</b><span className="text-xs text-gray-500">profile views</span></div>
                  <div><b className="text-xl block text-gray-900 dark:text-white">{o.newFollowers30}</b><span className="text-xs text-gray-500">new followers</span></div>
                  <div><b className="text-xl block text-gray-900 dark:text-white">{gbp(o.earned30)}</b><span className="text-xs text-gray-500">earned</span></div>
                </div>
                {o.canSeeViewers ? (o.viewers.length > 0 && <ul className="mt-3 space-y-1 text-sm">{o.viewers.map((v) => <li key={v.id}><Link href={v.username ? `/u/${v.username}` : "#"} className="flex items-center gap-2 hover:underline"><Eye className="w-4 h-4 text-emerald-600" aria-hidden="true" />{v.name}</Link></li>)}</ul>)
                  : <p className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-200"><Eye className="w-4 h-4 inline" aria-hidden="true" /> <b>See who viewed you</b> with Premium. <Link href="/pro" className="font-bold underline">Try Premium</Link></p>}
                <Link href="/earnings" className="mt-2 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Open Earnings</Link>
              </section>
              <section className={`${card} p-5`}>
                <p className={label}>Grow</p>
                <div className="mt-2"><PromoteButton kind="profile" refId={profile.id} label="Boost my profile" /></div>
                <Link href="/backstage" className="mt-3 flex items-center gap-1.5 text-sm text-gray-800 dark:text-gray-200 hover:underline"><Crown className="w-4 h-4 text-amber-500" aria-hidden="true" /><b>{backstageFrom !== null ? "Manage Backstage" : "Start Backstage"}</b>: monthly income from fans</Link>
                {!(e?.services.length) && <Link href="/services/new" className="mt-2 flex items-center gap-1.5 text-sm text-gray-800 dark:text-gray-200 hover:underline"><Star className="w-4 h-4 text-emerald-600" aria-hidden="true" /><b>Sell a service</b> so people can hire you</Link>}
                <Link href="/remix/new" className="mt-2 flex items-center gap-1.5 text-sm text-gray-800 dark:text-gray-200 hover:underline"><Rocket className="w-4 h-4 text-emerald-600" aria-hidden="true" /><b>Open a track for remixes</b></Link>
              </section>
              <section className={`${card} p-5`}><p className={label}>Share your profile</p><div className="mt-2"><ShareButtons path={`/u/${profile.username}`} /></div></section>
            </>
          )}

          {!o && e && (
            <section id="hire" className={`${card} p-5 scroll-mt-20`} data-testid="profile-work">
              <p className={label}>Work with {first}</p>
              {e.services.length === 0 ? <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Not taking paid bookings on GRID yet. Send a message to ask.</p> : (
                <>
                  {e.services.slice(0, 4).map((s) => <Link key={s.id} href={`/services/${s.id}`} className="mt-2 flex justify-between gap-2 text-sm hover:underline"><span className="truncate">{s.title}</span><b className="whitespace-nowrap">{s.fromPence ? `from ${gbp(s.fromPence)}` : "Ask"}</b></Link>)}
                  <p className="mt-2 text-xs text-gray-500 flex items-center gap-1"><ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />Payment held by GRID until it&apos;s done</p>
                  {book && <Link href={`/services/${book.id}`} className={`${btn} mt-3 w-full justify-center`}>Book {first}</Link>}
                </>
              )}
              <Link href={`/epk/${profile.username}`} className="mt-3 flex items-center gap-1 justify-center text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline" data-testid="profile-epk"><Stamp className="w-4 h-4" aria-hidden="true" />View press kit (EPK)</Link>
            </section>
          )}

          {!o && x.tiers.length > 0 && (
            <section className={`${card} p-5`} data-testid="profile-backstage">
              <p className={label}>Backstage</p>
              <ul className="mt-2 space-y-2 text-sm">{x.tiers.slice(0, 3).map((t) => <li key={t.id}><b className="text-gray-900 dark:text-white">{t.name}</b> · {gbp(t.pricePence)}/mo{t.perks && <span className="block text-xs text-gray-500 line-clamp-2">{t.perks}</span>}</li>)}</ul>
              <Link href={`/backstage/${profile.username}`} className={`${btn2} mt-3`}><Crown className="w-4 h-4" aria-hidden="true" />Join from {gbp(x.tiers[0].pricePence)}/mo</Link>
            </section>
          )}

          {e && e.links.length > 0 && (
            <section className={`${card} p-5`}>
              <p className={label}>Links</p>
              <div className="mt-2 flex flex-wrap gap-2">{e.links.map((l) => <a key={l.key} href={l.href} target="_blank" rel="noopener noreferrer nofollow" className="rounded-full bg-gray-100 dark:bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-zinc-700">{l.label} ↗</a>)}</div>
            </section>
          )}

          {!o && !isMe && x.similar.length > 0 && (
            <section className={`${card} p-5`} data-testid="profile-similar">
              <p className={label}>People also viewed</p>
              {x.similar.map((s) => (
                <Link key={s.id} href={`/u/${s.username}`} className="mt-2 flex items-center gap-2 text-sm hover:underline">
                  {s.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                  ) : <span className="w-8 h-8 rounded-full bg-emerald-800 text-white grid place-items-center text-xs font-bold">{s.name.slice(0, 1).toUpperCase()}</span>}
                  <span className="flex-1 min-w-0"><b className="block truncate text-gray-900 dark:text-white">{s.name}</b>{s.line && <span className="text-xs text-gray-500">{s.line}</span>}</span>
                </Link>
              ))}
            </section>
          )}

          {!user && (
            <section className={`${card} p-5`}>
              <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Users className="w-4 h-4 text-emerald-600" aria-hidden="true" />Join {first} on GRID</p>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Follow artists, book talent and sell your music.</p>
              <Link href={`/signup?redirect=/u/${profile.username}`} className={`${btn} mt-3 w-full justify-center`}>Join GRID free</Link>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
