import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { BadgeCheck, CalendarDays, MapPin, MessageCircle, ShoppingBag } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";
import { displayName, loadLinkPage } from "@/lib/link/server";
import { isBot, platformOf, profileLink, referrerHost, visitorHash } from "@/lib/link/core";
import FollowToggle from "@/components/follow/FollowToggle";
import LinkAsk from "./LinkAsk";
import LinkSubscribe from "./LinkSubscribe";

// GRID Link: a member's public link-in-bio page, at /@username.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const d = await loadLinkPage((await params).username).catch(() => null);
  if (!d) return { title: "GRID Link" };
  const name = displayName(d.profile);
  const description = (d.settings.headline || d.profile.headline || d.profile.bio || [d.profile.genre, d.profile.city].filter(Boolean).join(" · ") || `${name} on GRID`).slice(0, 160);
  return { title: `${name} | GRID`, description, openGraph: { title: name, description, images: d.profile.avatar_url ? [d.profile.avatar_url] : undefined } };
}

const KIND: Record<string, string> = { beat: "Beat", sample_pack: "Sample pack", service: "Service", merch: "Merch" };
const go = (u: string, t: string) => `/api/link/go?u=${u}&t=${encodeURIComponent(t)}`;
const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short" });
const fromPrice = (t: { price?: number }[] | null) => {
  const prices = (t ?? []).map((x) => Number(x.price)).filter((n) => Number.isFinite(n));
  if (!prices.length) return null;
  const min = Math.min(...prices);
  return min === 0 ? "Free" : `From £${min % 1 ? min.toFixed(2) : min}`;
};

export default async function GridLinkPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const d = await loadLinkPage(username);
  if (!d) notFound();
  const { profile: p, settings, items, events, products, canAi, hideBadge } = d;
  const name = displayName(p);

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const isOwner = user?.id === p.id;
  let following = false;
  if (user && !isOwner) {
    const { data } = await supabase.from("follows").select("id").eq("follower_id", user.id).eq("target_type", "user").eq("target_id", p.id).maybeSingle();
    following = !!data;
  }

  // Count the visit (not the owner, not link-preview bots). Never blocks the page.
  const h = await headers();
  const ua = h.get("user-agent");
  if (!isOwner && !isBot(ua)) {
    await createAdminClient()
      .from("link_events")
      .insert({ page_user_id: p.id, type: "view", referrer: referrerHost(h.get("referer"), h.get("host")), visitor_hash: visitorHash(clientIp(h), ua ?? "", p.id) })
      .then(({ error }) => error && console.error("[link view]", error.message), () => undefined);
  }

  const platforms = [
    { id: "spotify", url: profileLink(p.spotify, "https://open.spotify.com/artist/") },
    { id: "youtube", url: profileLink(p.youtube, "https://youtube.com/@") },
    { id: "soundcloud", url: profileLink(p.soundcloud, "https://soundcloud.com/") },
    { id: "instagram", url: profileLink(p.instagram, "https://instagram.com/") },
  ].filter((x) => x.url).map((x) => ({ ...x, meta: platformOf(x.url!) }));
  const featured = settings.featured_url ? { url: settings.featured_url, title: settings.featured_title || "Listen now", meta: platformOf(settings.featured_url) } : null;
  const headline = settings.headline || p.headline || [p.genre, p.city].filter(Boolean).join(" · ");
  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800";

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen pb-12">
      <div className="max-w-md mx-auto px-4 pt-6 space-y-3">
        {isOwner && (
          <p className="text-xs text-center rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 p-2.5">
            This is your GRID Link. Visits from you aren&apos;t counted. <Link href="/link" className="font-bold underline">Edit page</Link>
          </p>
        )}
        <section className={`${card} overflow-hidden shadow-sm`}>
          <div className="relative h-28 bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950">
            {p.cover_image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.cover_image} alt="" className="absolute inset-0 w-full h-full object-cover" />
            )}
          </div>
          <div className="px-5 pb-5 text-center">
            {p.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.avatar_url} alt={name} className="relative -mt-12 mx-auto w-24 h-24 rounded-full object-cover ring-4 ring-white dark:ring-zinc-900 bg-white" />
            ) : (
              <span aria-hidden="true" className="relative -mt-12 mx-auto w-24 h-24 rounded-full grid place-items-center bg-emerald-700 text-white text-3xl font-bold ring-4 ring-white dark:ring-zinc-900">{initials}</span>
            )}
            <h1 className="mt-2 text-xl font-bold text-gray-900 dark:text-white inline-flex items-center gap-1.5">{name}{d.tier !== "free" && <BadgeCheck className="w-5 h-5 text-emerald-600" aria-label="GRID Pro" />}</h1>
            {headline && <p className="text-sm text-gray-500 mt-0.5">{headline}</p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link href={user ? `/messages?to=${p.id}` : `/login?redirect=${encodeURIComponent(`/messages?to=${p.id}`)}`} className="py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center gap-1.5">
                <MessageCircle className="w-4 h-4" aria-hidden="true" /> Book me
              </Link>
              {isOwner ? (
                <Link href={`/u/${p.username}`} className="py-2.5 rounded-xl text-sm font-bold border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400">Full profile</Link>
              ) : (
                <FollowToggle targetType="user" targetId={p.id} initialFollowing={following} signedIn={!!user} loginRedirect={`/@${p.username}`} size="md" />
              )}
            </div>
          </div>
        </section>

        {featured && (
          <a href={go(p.id, "featured")} className="block rounded-2xl bg-zinc-900 text-white p-4 hover:ring-2 hover:ring-emerald-500">
            <span className="block text-[11px] font-bold uppercase tracking-wide text-emerald-300">{featured.meta ? `Listen on ${featured.meta.name}` : "Featured"}</span>
            <span className="block font-bold mt-0.5">{featured.title}</span>
          </a>
        )}

        {platforms.length > 0 && (
          <nav aria-label="Platforms" className="flex flex-wrap justify-center gap-2">
            {platforms.map((x) => (
              <a key={x.id} href={go(p.id, `platform:${x.id}`)} className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white" style={{ background: x.meta?.color ?? "#059669" }}>
                {x.meta?.name ?? x.id}
              </a>
            ))}
          </nav>
        )}

        {events.length > 0 && (
          <section aria-label="Upcoming shows" className="space-y-2">
            {events.map((e) => (
              <a key={e.id} href={go(p.id, `event:${e.id}`)} className={`${card} p-3.5 flex items-center gap-3 hover:border-emerald-400`}>
                <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center flex-none" aria-hidden="true"><CalendarDays className="w-5 h-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-gray-900 dark:text-white truncate">{when(e.start_date)} · {e.title}</span>
                  {(e.venue_name || e.venue_city) && <span className="block text-xs text-gray-500 truncate"><MapPin className="inline w-3 h-3" aria-hidden="true" /> {[e.venue_name, e.venue_city].filter(Boolean).join(", ")}</span>}
                </span>
                <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 flex-none">{fromPrice(e.ticket_types) ?? "Tickets"}</span>
              </a>
            ))}
          </section>
        )}

        {items.length > 0 && (
          <ul className="space-y-2">
            {items.map((it) => {
              const m = platformOf(it.url);
              return (
                <li key={it.id}>
                  <a href={go(p.id, it.id)} className={`${card} block py-3.5 px-4 text-center text-sm font-bold text-gray-900 dark:text-white hover:border-emerald-400`}>
                    {m && <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle" style={{ background: m.color }} aria-hidden="true" />}
                    {it.title}
                  </a>
                </li>
              );
            })}
          </ul>
        )}

        {products.length > 0 && (
          <section aria-label="Shop" className="grid grid-cols-2 gap-2">
            {products.map((x) => (
              <a key={x.id} href={go(p.id, `product:${x.id}`)} className={`${card} p-3 hover:border-emerald-400`}>
                <span className="block text-[11px] font-bold uppercase text-gray-500"><ShoppingBag className="inline w-3 h-3" aria-hidden="true" /> {KIND[x.kind] ?? "Shop"}</span>
                <span className="block text-sm font-bold text-gray-900 dark:text-white line-clamp-2 mt-0.5">{x.title}</span>
                <span className="block text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-1">£{(x.price_pence / 100).toFixed(2)}</span>
              </a>
            ))}
          </section>
        )}

        {canAi && settings.ai_enabled && <LinkAsk username={p.username} firstName={name.split(" ")[0]} />}
        {settings.collect_emails && !isOwner && <LinkSubscribe username={p.username} name={name} />}

        {!hideBadge && (
          <p className="pt-2 text-center text-xs text-gray-400">
            Made with GRID · <Link href="/signup?from=link" className="underline hover:text-emerald-700">Create your free GRID Link</Link>
          </p>
        )}
      </div>
    </div>
  );
}
