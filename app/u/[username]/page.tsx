import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BadgeCheck, BarChart3, Briefcase, CalendarDays, Check, Crown, Disc3, ExternalLink, Camera, Eye, Globe, MapPin,
  MessageCircle, Music2, Pencil, Rocket, ShoppingBag, Sparkles, Star, Users, Play,
} from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PUBLIC_PROFILE_COLUMNS } from "@/lib/db/public-columns";
import { openToLabels } from "@/lib/open-to";
import { getTier } from "@/lib/pro";
import { fromPrice } from "@/lib/services/server";
import type { Package } from "@/lib/services/catalog";
import { EventCard } from "@/components/EventCard";
import MessageButton from "@/components/MessageButton";
import TipButton from "@/components/coins/TipButton";
import PromoteButton from "@/components/promote/PromoteButton";
import FollowToggle from "@/components/follow/FollowToggle";
import ShareProfile from "@/components/profile/ShareProfile";
import type { Event } from "@/lib/types";

export const dynamic = "force-dynamic";

type Profile = {
  id: string; full_name: string | null; username: string | null; role: string | null; bio: string | null; avatar_url: string | null;
  cover_image: string | null; city: string | null; genre: string | null; label: string | null; headline: string | null; open_to: string[] | null;
  website: string | null; instagram: string | null; twitter: string | null; spotify: string | null; youtube: string | null; soundcloud: string | null;
  is_public: boolean | null; created_at: string;
};
type Track = { id: string; body: string | null; audio_url: string; audio_title: string | null; image_url: string | null; created_at: string };
type Post = { id: string; body: string | null; image_url: string | null; audio_title: string | null; created_at: string };
type Service = { id: string; title: string; category: string | null; cover_url: string | null; packages: Package[]; rating_avg: number | string; rating_count: number; orders_completed: number };
type Listing = { id: string; kind: string; title: string; price_pence: number; cover_url: string | null };
type Group = { slug: string; name: string; member_count: number; category: string };

const KIND: Record<string, string> = { beat: "Beat", sample_pack: "Sample pack", service: "Service", merch: "Merch" };
const gbp = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;
const compact = (n: number) => (n < 1000 ? String(n) : n < 10000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K` : `${Math.round(n / 1000)}K`);
const safeName = (p: Pick<Profile, "full_name" | "username">) => (p.full_name && !p.full_name.includes("@") ? p.full_name : p.username) || "GRID member";
const ago = (d: string) => {
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  return days < 1 ? "today" : days < 7 ? `${days}d ago` : new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};
/** The date N days ago as YYYY-MM-DD. */
function daysAgo(n: number) {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}
const nowIso = () => new Date().toISOString();
/** Social handles may be stored as a full URL or a bare handle. */
const social = (v: string | null, base: string) => (!v ? null : /^https?:\/\//i.test(v) ? v : `${base}${v.replace(/^@/, "")}`);

async function loadProfile(username: string) {
  const supabase = await createServerSupabase();
  const { data } = await supabase.from("profiles").select(PUBLIC_PROFILE_COLUMNS).ilike("username", username).maybeSingle();
  return { supabase, profile: data as unknown as Profile | null };
}

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const { profile } = await loadProfile(username).catch(() => ({ profile: null }));
  if (!profile || !profile.is_public) return { title: "Profile | GRID", robots: { index: false } };
  const name = safeName(profile);
  const about = profile.headline || profile.bio || [profile.role, profile.genre, profile.city].filter(Boolean).join(" · ") || "Music industry profile on GRID";
  return {
    title: `${name} (@${profile.username}) | GRID`,
    description: about.slice(0, 160),
    openGraph: { title: `${name} on GRID`, description: about.slice(0, 160), images: profile.avatar_url ? [profile.avatar_url] : undefined, type: "profile" },
  };
}

export default async function PublicProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const { supabase, profile } = await loadProfile(username);
  const { data: { user } } = await supabase.auth.getUser();

  // Private profiles are only visible to their owner.
  if (!profile || (!profile.is_public && profile.id !== user?.id)) return notFound();

  const admin = createAdminClient();
  const isOwn = user?.id === profile.id;
  const name = safeName(profile);
  const path = `/u/${profile.username}`;
  const since30 = daysAgo(30);

  // Record the visit for "Who viewed your profile" (logged-in visitors only, once a day).
  if (user && !isOwn) {
    await admin.from("profile_views").upsert({ viewer_id: user.id, viewed_id: profile.id }, { onConflict: "viewer_id,viewed_id,viewed_on", ignoreDuplicates: true })
      .then(({ error }) => error && console.error("[profile_views]", error.message), () => undefined);
  }

  const [followers, following, iFollow, tracksRes, postsRes, servicesRes, listingsRes, tiersRes, groupsRes, interestRes, tier, viewsRes] = await Promise.all([
    admin.from("follows").select("id", { count: "exact", head: true }).eq("target_type", "user").eq("target_id", profile.id),
    admin.from("follows").select("id", { count: "exact", head: true }).eq("follower_id", profile.id),
    user && !isOwn ? admin.from("follows").select("id").eq("follower_id", user.id).eq("target_type", "user").eq("target_id", profile.id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("posts").select("id, body, audio_url, audio_title, image_url, created_at").eq("author_id", profile.id).not("audio_url", "is", null).order("created_at", { ascending: false }).limit(6),
    admin.from("posts").select("id, body, image_url, audio_title, created_at").eq("author_id", profile.id).order("created_at", { ascending: false }).limit(4),
    admin.from("service_listings").select("id, title, category, cover_url, packages, rating_avg, rating_count, orders_completed").eq("seller_id", profile.id).eq("status", "active").order("orders_completed", { ascending: false }).limit(4),
    admin.from("marketplace_listings").select("id, kind, title, price_pence, cover_url").eq("seller_id", profile.id).eq("status", "active").order("created_at", { ascending: false }).limit(6),
    admin.from("backstage_tiers").select("name, price_pence").eq("artist_id", profile.id).eq("active", true).order("price_pence"),
    admin.from("grid_groups").select("slug, name, member_count, category").eq("owner_id", profile.id).eq("visibility", "public").order("member_count", { ascending: false }).limit(4),
    supabase.from("event_interest").select("event_id, status").eq("user_id", profile.id),
    getTier(profile.id).catch(() => "free" as const),
    isOwn ? admin.from("profile_views").select("viewer_id", { count: "exact", head: true }).eq("viewed_id", profile.id).gte("viewed_on", since30) : Promise.resolve({ count: null }),
  ]);

  const tracks = (tracksRes.data ?? []) as Track[];
  const posts = ((postsRes.data ?? []) as Post[]).filter((p) => p.body?.trim() || p.image_url);
  const services = (servicesRes.data ?? []) as Service[];
  const listings = (listingsRes.data ?? []) as Listing[];
  const tiers = (tiersRes.data ?? []) as { name: string; price_pence: number }[];
  const groups = (groupsRes.data ?? []) as Group[];
  const isPro = tier !== "free";
  const backstageFrom = tiers.length ? tiers[0].price_pence : null;
  const serviceFrom = services.length ? Math.min(...services.map((s) => fromPrice(s.packages))) : null;
  const reviews = services.reduce((n, s) => n + s.rating_count, 0);
  const rating = reviews ? services.reduce((n, s) => n + Number(s.rating_avg) * s.rating_count, 0) / reviews : 0;
  const jobsDone = services.reduce((n, s) => n + s.orders_completed, 0);

  const interest = (interestRes.data ?? []) as { event_id: string; status: string }[];
  const goingIds = interest.filter((i) => i.status === "going").map((i) => i.event_id);
  let events: Event[] = [];
  if (goingIds.length) {
    const { data } = await supabase.from("events").select("*").in("id", goingIds).gte("start_date", nowIso()).order("start_date").limit(3);
    events = (data as Event[]) ?? [];
  }

  const links = [
    { href: social(profile.spotify, "https://open.spotify.com/artist/"), label: "Spotify", Icon: Music2 },
    { href: social(profile.soundcloud, "https://soundcloud.com/"), label: "SoundCloud", Icon: Disc3 },
    { href: social(profile.youtube, "https://youtube.com/@"), label: "YouTube", Icon: Play },
    { href: social(profile.instagram, "https://instagram.com/"), label: "Instagram", Icon: Camera },
    { href: social(profile.twitter, "https://x.com/"), label: "X", Icon: ExternalLink },
    { href: profile.website ? (/^https?:\/\//.test(profile.website) ? profile.website : `https://${profile.website}`) : null, label: "Website", Icon: Globe },
  ].filter((l): l is { href: string; label: string; Icon: typeof Globe } => !!l.href);

  // Owner checklist: what makes a profile convert.
  const checklist = [
    { done: !!profile.avatar_url, label: "Add a profile photo", href: "/profile/edit" },
    { done: !!profile.full_name && !profile.full_name.includes("@"), label: "Add your real or artist name", href: "/profile/edit" },
    { done: !!profile.headline, label: "Write a headline (e.g. “Techno producer & DJ”)", href: "/profile/edit" },
    { done: !!profile.cover_image, label: "Add a cover image", href: "/profile/edit" },
    { done: (profile.bio ?? "").length >= 60, label: "Write a bio of 2–3 sentences", href: "/profile/edit" },
    { done: !!(profile.open_to && profile.open_to.length), label: "Say what you're open to (bookings, collabs…)", href: "/profile/edit" },
    { done: links.length > 0, label: "Link your Spotify, SoundCloud or Instagram", href: "/profile/edit" },
    { done: tracks.length > 0, label: "Share a track", href: "/home#composer" },
    { done: services.length > 0 || listings.length > 0, label: "Sell a service, beat or merch", href: "/services/new" },
  ];
  const strength = Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100);

  const meta = [profile.role && profile.role !== "admin" ? profile.role.replace(/_/g, " ") : null, profile.genre, profile.label].filter(Boolean) as string[];
  const openTo = openToLabels(profile.open_to);
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";
  const h2 = "text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2";
  const btnPrimary = "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors";
  const btnOutline = "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-800 dark:text-gray-200 hover:border-emerald-500 transition-colors";
  const sections = [
    tracks.length && { id: "music", label: "Music" },
    services.length && { id: "services", label: "Services" },
    listings.length && { id: "shop", label: "Shop" },
    { id: "about", label: "About" },
    events.length && { id: "events", label: "Events" },
    posts.length && { id: "activity", label: "Activity" },
  ].filter(Boolean) as { id: string; label: string }[];

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
        {/* ---------- Header ---------- */}
        <section className={`${card} overflow-hidden`}>
          <div className="relative h-36 sm:h-52 bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950">
            {profile.cover_image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.cover_image} alt="" className="absolute inset-0 w-full h-full object-cover" />
            )}
            {isOwn && (
              <Link href="/profile/edit" className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-black/50 text-white hover:bg-black/70 backdrop-blur">
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> {profile.cover_image ? "Change cover" : "Add cover"}
              </Link>
            )}
          </div>
          <div className="px-5 sm:px-8 pb-6">
            <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-5">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatar_url} alt={name} className="relative -mt-12 sm:-mt-16 w-24 h-24 sm:w-32 sm:h-32 flex-none rounded-full object-cover ring-4 ring-white dark:ring-zinc-900 bg-white" />
              ) : (
                <span aria-hidden="true" className="relative -mt-12 sm:-mt-16 w-24 h-24 sm:w-32 sm:h-32 flex-none rounded-full grid place-items-center bg-emerald-700 text-white text-4xl font-bold ring-4 ring-white dark:ring-zinc-900">
                  {name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="flex-1 min-w-0 sm:pt-3">
                <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white flex flex-wrap items-center gap-2">
                  <span className="break-words">{name}</span>
                  {isPro && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"><Star className="w-3 h-3" aria-hidden="true" /> {tier === "premium" ? "Premium" : "Pro"}</span>}
                  {jobsDone >= 10 && rating >= 4.8 && <BadgeCheck className="w-6 h-6 text-emerald-600" aria-label="Top rated" />}
                </h1>
                {profile.headline && <p className="text-gray-700 dark:text-gray-300 mt-0.5">{profile.headline}</p>}
                <p className="text-sm text-gray-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>@{profile.username}</span>
                  {meta.map((m) => <span key={m} className="capitalize">· {m}</span>)}
                  {profile.city && <span className="inline-flex items-center gap-0.5">· <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> {profile.city}</span>}
                </p>
              </div>
            </div>

            {openTo.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Open to">
                {openTo.map((o) => <li key={o.value} className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300"><Check className="w-3.5 h-3.5" aria-hidden="true" /> {o.label}</li>)}
              </ul>
            )}

            <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <div><dt className="sr-only">Followers</dt><dd><span className="font-bold text-gray-900 dark:text-white">{compact(followers.count ?? 0)}</span> <span className="text-gray-500">followers</span></dd></div>
              <div><dt className="sr-only">Following</dt><dd><span className="font-bold text-gray-900 dark:text-white">{compact(following.count ?? 0)}</span> <span className="text-gray-500">following</span></dd></div>
              {reviews > 0 && <div><dt className="sr-only">Rating</dt><dd className="inline-flex items-center gap-1"><Star className="w-4 h-4 text-amber-500 fill-amber-500" aria-hidden="true" /><span className="font-bold text-gray-900 dark:text-white">{rating.toFixed(1)}</span> <span className="text-gray-500">({reviews} reviews)</span></dd></div>}
              {jobsDone > 0 && <div><dt className="sr-only">Jobs completed</dt><dd><span className="font-bold text-gray-900 dark:text-white">{jobsDone}</span> <span className="text-gray-500">jobs done</span></dd></div>}
            </dl>

            {/* Actions */}
            <div className="mt-5 flex flex-wrap gap-2">
              {isOwn ? (
                <>
                  <Link href="/profile/edit" className={btnPrimary}><Pencil className="w-4 h-4" aria-hidden="true" /> Edit profile</Link>
                  <PromoteButton kind="profile" refId={profile.id} label="Boost profile" className={btnOutline} />
                  <ShareProfile path={path} name={name} className={btnOutline} />
                </>
              ) : user ? (
                <>
                  <FollowToggle targetType="user" targetId={profile.id} initialFollowing={!!iFollow.data} size="md" />
                  <MessageButton otherUserId={profile.id} />
                  {serviceFrom !== null && <a href="#services" className={btnPrimary}><Briefcase className="w-4 h-4" aria-hidden="true" /> Hire · from {gbp(serviceFrom)}</a>}
                  {backstageFrom !== null && <Link href={`/backstage/${profile.username}`} className={btnOutline}><Crown className="w-4 h-4 text-amber-500" aria-hidden="true" /> Join Backstage · {gbp(backstageFrom)}/mo</Link>}
                  <TipButton targetType="profile" targetId={profile.id} creatorName={name} className={btnOutline} />
                  <ShareProfile path={path} name={name} className={btnOutline} />
                </>
              ) : (
                <>
                  <Link href={`/login?redirect=${encodeURIComponent(path)}`} className={btnPrimary}>Follow {name.split(" ")[0]}</Link>
                  <Link href={`/signup?redirect=${encodeURIComponent(path)}`} className={btnOutline}><MessageCircle className="w-4 h-4" aria-hidden="true" /> Join GRID to message</Link>
                  <ShareProfile path={path} name={name} className={btnOutline} />
                </>
              )}
            </div>
          </div>

          {sections.length > 1 && (
            <nav aria-label="Profile sections" className="border-t border-gray-100 dark:border-zinc-800 px-3 sm:px-6 flex gap-1 overflow-x-auto">
              {sections.map((s) => <a key={s.id} href={`#${s.id}`} className="flex-none px-3 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-emerald-700 dark:hover:text-emerald-400 border-b-2 border-transparent hover:border-emerald-600">{s.label}</a>)}
            </nav>
          )}
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* ---------- Main column ---------- */}
          <div className="space-y-6 min-w-0">
            {isOwn && strength < 100 && (
              <section className={`${card} p-5 sm:p-6`} aria-labelledby="strength-h">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="strength-h" className={h2}><Sparkles className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Profile strength</h2>
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{strength}%</span>
                </div>
                <div className="mt-3 h-2 rounded-full bg-gray-100 dark:bg-zinc-800 overflow-hidden" role="progressbar" aria-valuenow={strength} aria-valuemin={0} aria-valuemax={100} aria-label="Profile strength">
                  <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${strength}%` }} />
                </div>
                <p className="text-sm text-gray-500 mt-3">Complete profiles get more bookings, follows and sales. Only you can see this.</p>
                <ul className="mt-3 grid sm:grid-cols-2 gap-2">
                  {checklist.filter((c) => !c.done).slice(0, 6).map((c) => (
                    <li key={c.label}><Link href={c.href} className="flex items-center gap-2 rounded-xl border border-gray-200 dark:border-zinc-700 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:border-emerald-500"><span className="w-4 h-4 rounded-full border-2 border-gray-300 dark:border-zinc-600 flex-none" aria-hidden="true" /> {c.label}</Link></li>
                  ))}
                </ul>
              </section>
            )}

            {tracks.length > 0 && (
              <section id="music" className={`${card} p-5 sm:p-6 scroll-mt-20`} aria-labelledby="music-h">
                <h2 id="music-h" className={h2}><Music2 className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Music</h2>
                <ul className="mt-4 space-y-3">
                  {tracks.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 rounded-xl bg-gray-50 dark:bg-zinc-800/60 p-3">
                      {t.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={t.image_url} alt="" className="w-12 h-12 rounded-lg object-cover flex-none" />
                      ) : (
                        <span className="w-12 h-12 rounded-lg bg-emerald-700 text-white grid place-items-center flex-none" aria-hidden="true"><Music2 className="w-5 h-5" /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-900 dark:text-white truncate">{t.audio_title || t.body?.slice(0, 60) || "Untitled track"}</p>
                        <audio controls preload="none" src={t.audio_url} className="mt-1 w-full h-8" aria-label={`Play ${t.audio_title || "track"}`} />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {services.length > 0 && (
              <section id="services" className={`${card} p-5 sm:p-6 scroll-mt-20`} aria-labelledby="svc-h">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="svc-h" className={h2}><Briefcase className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Hire {name.split(" ")[0]}</h2>
                  <span className="text-xs text-gray-500">Payment held safely until the work is done</span>
                </div>
                <ul className="mt-4 grid sm:grid-cols-2 gap-3">
                  {services.map((s) => (
                    <li key={s.id}>
                      <Link href={`/services/${s.id}`} className="group block h-full rounded-xl border border-gray-200 dark:border-zinc-700 overflow-hidden hover:border-emerald-500 transition-colors">
                        <div className="h-28 bg-gradient-to-br from-emerald-600 to-zinc-900 relative">
                          {s.cover_url && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={s.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="p-3">
                          <p className="font-semibold text-gray-900 dark:text-white line-clamp-2 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">{s.title}</p>
                          <div className="mt-2 flex items-center justify-between text-sm">
                            <span className="text-gray-500 inline-flex items-center gap-1">{s.rating_count > 0 ? <><Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" /> {Number(s.rating_avg).toFixed(1)} ({s.rating_count})</> : "New"}</span>
                            <span className="font-bold text-gray-900 dark:text-white">From {gbp(fromPrice(s.packages))}</span>
                          </div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {listings.length > 0 && (
              <section id="shop" className={`${card} p-5 sm:p-6 scroll-mt-20`} aria-labelledby="shop-h">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="shop-h" className={h2}><ShoppingBag className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Shop</h2>
                  <Link href="/marketplace" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Open marketplace</Link>
                </div>
                <ul className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {listings.map((l) => (
                    <li key={l.id}>
                      <Link href="/marketplace" className="block rounded-xl border border-gray-200 dark:border-zinc-700 overflow-hidden hover:border-emerald-500 transition-colors">
                        <div className="aspect-square bg-gradient-to-br from-zinc-800 to-emerald-800 relative grid place-items-center">
                          {l.cover_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={l.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
                          ) : (
                            <Disc3 className="w-8 h-8 text-white/70" aria-hidden="true" />
                          )}
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[11px] font-bold bg-black/60 text-white">{KIND[l.kind] ?? "Item"}</span>
                        </div>
                        <div className="p-2.5">
                          <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{l.title}</p>
                          <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{gbp(l.price_pence)}</p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section id="about" className={`${card} p-5 sm:p-6 scroll-mt-20`} aria-labelledby="about-h">
              <h2 id="about-h" className={h2}><Users className="w-5 h-5 text-emerald-600" aria-hidden="true" /> About</h2>
              {profile.bio ? (
                <p className="mt-3 text-gray-700 dark:text-gray-300 whitespace-pre-line leading-relaxed">{profile.bio}</p>
              ) : (
                <p className="mt-3 text-gray-500">{isOwn ? <>Tell people what you do, who you&apos;ve worked with and what you&apos;re looking for. <Link href="/profile/edit" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Add a bio</Link></> : `${name} hasn't added a bio yet.`}</p>
              )}
              <dl className="mt-4 grid sm:grid-cols-3 gap-3 text-sm">
                {profile.genre && <div className="rounded-xl bg-gray-50 dark:bg-zinc-800/60 p-3"><dt className="text-gray-500">Genre</dt><dd className="font-semibold text-gray-900 dark:text-white">{profile.genre}</dd></div>}
                {profile.city && <div className="rounded-xl bg-gray-50 dark:bg-zinc-800/60 p-3"><dt className="text-gray-500">Based in</dt><dd className="font-semibold text-gray-900 dark:text-white">{profile.city}</dd></div>}
                <div className="rounded-xl bg-gray-50 dark:bg-zinc-800/60 p-3"><dt className="text-gray-500">On GRID since</dt><dd className="font-semibold text-gray-900 dark:text-white">{new Date(profile.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</dd></div>
              </dl>
            </section>

            {events.length > 0 && (
              <section id="events" className="scroll-mt-20" aria-labelledby="ev-h">
                <h2 id="ev-h" className={`${h2} mb-3`}><CalendarDays className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Going to</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {events.map((e) => (
                    <EventCard key={e.id} event={e} artists={e.artists || []} venue={e.venue || null} promoter={e.organizer ? { slug: e.organizer.slug ?? "", name: e.organizer.name ?? "" } : null} />
                  ))}
                </div>
              </section>
            )}

            {posts.length > 0 && (
              <section id="activity" className={`${card} p-5 sm:p-6 scroll-mt-20`} aria-labelledby="act-h">
                <h2 id="act-h" className={h2}><MessageCircle className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Recent activity</h2>
                <ul className="mt-3 divide-y divide-gray-100 dark:divide-zinc-800">
                  {posts.map((p) => (
                    <li key={p.id} className="py-3 flex gap-3">
                      {p.image_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.image_url} alt="" className="w-14 h-14 rounded-lg object-cover flex-none" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm text-gray-800 dark:text-gray-200 line-clamp-3 whitespace-pre-line">{p.body || p.audio_title}</p>
                        <p className="text-xs text-gray-500 mt-1">{ago(p.created_at)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {!isOwn && !tracks.length && !services.length && !listings.length && !posts.length && !events.length && (
              <p className={`${card} p-8 text-center text-gray-500`}>{name} hasn&apos;t shared anything yet. Follow to see their first posts, tracks and gigs.</p>
            )}
          </div>

          {/* ---------- Sidebar ---------- */}
          <aside className="space-y-4">
            {isOwn && (
              <section className={`${card} p-5`} aria-labelledby="ins-h">
                <h2 id="ins-h" className={h2}><BarChart3 className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Your insights</h2>
                <p className="mt-3 flex items-baseline gap-2"><span className="text-3xl font-bold text-gray-900 dark:text-white">{viewsRes.count ?? 0}</span><span className="text-sm text-gray-500">profile views in 30 days</span></p>
                <Link href={isPro ? "/pro/analytics" : "/pro"} className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
                  <Eye className="w-4 h-4" aria-hidden="true" /> {isPro ? "See who viewed you" : "See who viewed you with Pro"}
                </Link>
                <div className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3">
                  <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5"><Rocket className="w-4 h-4" aria-hidden="true" /> Get seen by more bookers</p>
                  <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80 mt-0.5">Boost puts your profile at the top of search and People to Follow.</p>
                  <div className="mt-2"><PromoteButton kind="profile" refId={profile.id} label="Boost from £2.99" /></div>
                </div>
              </section>
            )}

            {!isOwn && (serviceFrom !== null || (profile.open_to ?? []).includes("bookings")) && (
              <section className="rounded-2xl bg-gradient-to-br from-emerald-700 to-zinc-900 text-white p-5" aria-labelledby="work-h">
                <h2 id="work-h" className="font-bold text-lg">Work with {name.split(" ")[0]}</h2>
                <p className="text-sm text-white/80 mt-1">{serviceFrom !== null ? `Book a service from ${gbp(serviceFrom)}. Your payment is held safely until the job is done.` : "Available for bookings. Send a message with your date, city and budget."}</p>
                <div className="mt-4 flex flex-col gap-2">
                  {serviceFrom !== null && <a href="#services" className="text-center px-4 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50">See services</a>}
                  {user ? <MessageButton otherUserId={profile.id} /> : <Link href={`/login?redirect=${encodeURIComponent(path)}`} className="text-center px-4 py-2.5 rounded-full font-bold border border-white/60 hover:bg-white/10">Log in to get in touch</Link>}
                </div>
              </section>
            )}

            {(backstageFrom !== null || isOwn) && (
              <section className={`${card} p-5`} aria-labelledby="bs-h">
                <h2 id="bs-h" className={h2}><Crown className="w-5 h-5 text-amber-500" aria-hidden="true" /> Backstage</h2>
                {backstageFrom !== null ? (
                  <>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">{isOwn ? "Your fan membership is live." : `Support ${name.split(" ")[0]} monthly and get members-only posts and early access.`}</p>
                    <ul className="mt-3 space-y-2">
                      {tiers.map((t) => <li key={t.price_pence} className="flex justify-between text-sm"><span className="text-gray-700 dark:text-gray-300">{t.name}</span><span className="font-bold text-gray-900 dark:text-white">{gbp(t.price_pence)}/mo</span></li>)}
                    </ul>
                    <Link href={isOwn ? "/backstage" : `/backstage/${profile.username}`} className={`mt-4 w-full ${btnPrimary}`}>{isOwn ? "Manage Backstage" : "Join Backstage"}</Link>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">Earn monthly income from your biggest fans with members-only posts and early access.</p>
                    <Link href="/backstage" className={`mt-4 w-full ${btnPrimary}`}>Start Backstage</Link>
                  </>
                )}
              </section>
            )}

            {links.length > 0 && (
              <section className={`${card} p-5`} aria-labelledby="links-h">
                <h2 id="links-h" className={h2}><Globe className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Listen & follow</h2>
                <ul className="mt-3 space-y-1">
                  {links.map(({ href, label, Icon }) => (
                    <li key={label}><a href={href} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800 hover:text-emerald-700 dark:hover:text-emerald-400"><Icon className="w-4 h-4" aria-hidden="true" /> {label} <ExternalLink className="w-3.5 h-3.5 ml-auto text-gray-400" aria-hidden="true" /></a></li>
                  ))}
                </ul>
              </section>
            )}

            {groups.length > 0 && (
              <section className={`${card} p-5`} aria-labelledby="grp-h">
                <h2 id="grp-h" className={h2}><Users className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Groups {isOwn ? "you run" : `${name.split(" ")[0]} runs`}</h2>
                <ul className="mt-3 space-y-2">
                  {groups.map((g) => (
                    <li key={g.slug}><Link href={`/groups/${g.slug}`} className="flex items-center justify-between gap-2 text-sm hover:text-emerald-700 dark:hover:text-emerald-400"><span className="font-semibold truncate text-gray-800 dark:text-gray-200">{g.name}</span><span className="text-gray-500 flex-none">{compact(g.member_count)} members</span></Link></li>
                  ))}
                </ul>
              </section>
            )}

            {isOwn && !isPro && (
              <section className="rounded-2xl bg-zinc-900 text-white p-5">
                <p className="font-bold flex items-center gap-1.5"><Star className="w-4 h-4 text-amber-400" aria-hidden="true" /> Go Pro</p>
                <p className="text-sm text-white/70 mt-1">A Pro badge, see who viewed your profile, half the selling fee and more messages each week.</p>
                <Link href="/pro" className="mt-3 inline-block px-4 py-2 rounded-full text-sm font-bold bg-emerald-600 hover:bg-emerald-700">Try Pro free</Link>
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
