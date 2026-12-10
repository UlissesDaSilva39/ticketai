import { Suspense } from "react";
import { createServerSupabase } from "@/lib/supabase/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { Event } from "@/lib/types";
import ViewTracker from "@/components/ViewTracker";
import { ticketAllIn, ticketFeeEach, ticketFromAllIn, ticketOnSale } from "@/lib/fees";
import CheckoutLink from "@/components/CheckoutLink";
import WaitlistButton from "@/components/WaitlistButton";
import FollowButton from "@/components/FollowButton";
import ShareButton from "@/components/ShareButton";
import InterestButtons from "@/components/InterestButtons";
import ReviewsSection from "@/components/ReviewsSection";
import EventTabs from "@/components/EventTabs";
import ShareSheet from "@/components/ShareSheet";

import EventArtists from "@/components/event/EventArtists";
import EventArtistMerch from "@/components/event/EventArtistMerch";
import { SaveButton } from "@/components/wallet/SaveButton";
export const dynamic = "force-dynamic";

const SITE_URL =
  process.env.NEXT_PUBLIC_ROOT_URL || "https://GRID.org.uk";

type EventWithVenue = Event & {
  venues: { name: string; slug: string; city: string } | null;
  lineup?: Array<{ name: string; time?: string; photo?: string; bio?: string }>;
};

function EventStructuredData({ event, sold }: { event: EventWithVenue; sold?: Map<string, number> }) {
  // Google shows the price a buyer actually pays: the cheapest ticket on sale, booking fee included.
  const from = ticketFromAllIn(event.ticket_types, sold);
  const lowPrice = from ?? 0;

  const json = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    startDate: event.start_date,
    endDate: event.end_date || event.start_date,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode:
      event.event_type === "live-stream"
        ? "https://schema.org/OnlineEventAttendanceMode"
        : event.event_type === "hybrid"
        ? "https://schema.org/MixedEventAttendanceMode"
        : "https://schema.org/OfflineEventAttendanceMode",
    location: event.venues
      ? {
          "@type": "Place",
          name: event.venues.name,
          address: {
            "@type": "PostalAddress",
            addressLocality: event.venues.city || "",
            addressCountry: "GB",
          },
        }
      : event.stream_url
      ? {
          "@type": "VirtualLocation",
          url: event.stream_url,
        }
      : undefined,
    image: event.hero_image ? [event.hero_image] : undefined,
    description: event.description || undefined,
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}/event/${event.id}`,
      priceCurrency: "GBP",
      price: lowPrice,
      priceValidUntil: event.start_date,
      availability:
        from !== null
          ? "https://schema.org/InStock"
          : "https://schema.org/SoldOut",
      validFrom: event.created_at,
    },
    organizer: {
      "@type": "Organization",
      name: "GRID",
      url: SITE_URL,
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(json).replace(/</g, "\\u003c"),
      }}
    />
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: event } = await supabase
    .from("events")
    .select("title, description, hero_image")
    .eq("id", id)
    .single();

  if (!event) {
    return {
      title: "Event not found",
    };
  }

  const desc = event.description || "Get tickets on GRID.";

  return {
    title: event.title,
    description: desc,
    openGraph: {
      title: event.title,
      description: desc,
      type: "website",
      images: [
        {
          url: "/api/og?event=" + id,
          width: 1200,
          height: 630,
          alt: event.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: event.title,
      description: desc,
      images: ["/api/og?event=" + id],
    },
  };
}

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const activeTab = tab || "about";

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: event } = await supabase
    .from("events")
    .select("*, venues:venue_id(name, slug, city)")
    .eq("id", id)
    .single();

  if (!event) {
    return notFound();
  }

  const e = event as EventWithVenue;

  const startDate = new Date(e.start_date);

  const ticketTypes = Array.isArray(e.ticket_types) ? e.ticket_types : [];


  const totalCapacity = ticketTypes.reduce(
    (sum, t) => sum + Number(t.quantity || 0),
    0
  );

  const { data: soldRows, count: soldCount } = await supabase
    .from("tickets")
    .select("ticket_type", { count: "exact" })
    .eq("event_id", id)
    .neq("status", "cancelled")
    .limit(50000);

  const sold = soldCount ?? (soldRows ?? []).length;
  // Tickets sold per type, so a sold-out type never sets the "From" price.
  const soldByType = new Map<string, number>();
  for (const r of soldRows ?? []) soldByType.set(String(r.ticket_type ?? ""), (soldByType.get(String(r.ticket_type ?? "")) ?? 0) + 1);
  // The lowest price a buyer can pay right now, booking fee included (null = nothing on sale).
  const fromAllIn = ticketFromAllIn(ticketTypes, soldByType);
  const onSaleCount = ticketTypes.filter((t) => ticketOnSale(t, soldByType)).length;

  const remainingTickets = Math.max(totalCapacity - sold, 0);

  const { data: interestData } = await supabase
    .from("event_interest")
    .select("user_id, status")
    .eq("event_id", id);

  const interestedCount = (interestData || []).filter(
    (i) => i.status === "interested"
  ).length;
  const goingCount = (interestData || []).filter(
    (i) => i.status === "going"
  ).length;

  let myInterest: "interested" | "going" | null = null;
  if (user) {
    const mine = (interestData || []).find((i) => i.user_id === user.id);
    if (mine) myInterest = mine.status as "interested" | "going";
  }

  let friendsGoing: Array<{ id: string; full_name: string | null; username: string | null }> = [];
  if (user) {
    const { data: friendships } = await supabase
      .from("friendships")
      .select("user_id, friend_id")
      .eq("status", "accepted")
      .or("user_id.eq." + user.id + ",friend_id.eq." + user.id);

    const friendIds = (friendships || []).map((f) =>
      f.user_id === user.id ? f.friend_id : f.user_id
    );

    if (friendIds.length > 0) {
      const goingFriendIds = (interestData || [])
        .filter(
          (i) => i.status === "going" && friendIds.includes(i.user_id)
        )
        .map((i) => i.user_id);

      if (goingFriendIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, username")
          .in("id", goingFriendIds);
        friendsGoing = profiles || [];
      }
    }
  }

  const isSoldOut = totalCapacity > 0 && sold >= totalCapacity;

  const { data: reviewsData, error: reviewsError } = await supabase
    .from("event_reviews")
    .select("id, rating, comment, user_id, created_at, profiles!inner(full_name, username)")
    .eq("event_id", id)
    .order("created_at", { ascending: false });

  const reviews = (reviewsData || []).map((r: { id: string; rating: number; comment: string | null; user_id: string; created_at: string; profiles: { full_name: string | null; username: string | null } | { full_name: string | null; username: string | null }[] }) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    user_id: r.user_id,
    created_at: r.created_at,
    profiles: Array.isArray(r.profiles) ? r.profiles[0] : r.profiles,
  }));

  const myReview = user ? reviews.find((r) => r.user_id === user.id) : null;
  const canReview = !!user && !!myInterest;


  // ---- Event artists (for "Listen before you buy") ----
  let eventArtists: Array<{
    id: string;
    username: string | null;
    full_name: string | null;
    avatar_url: string | null;
    genre: string | null;
    city: string | null;
    role: string | null;
  }> = [];
  let tracksByArtist: Record<
    string,
    Array<{
      id: string;
      title: string;
      artist_name: string | null;
      audio_url: string | null;
      cover_url: string | null;
      duration_seconds: number | null;
    }>
  > = {};

  try {
    const { data: eaRows } = await supabase
      .from("event_artists")
      .select("artist_id, role")
      .eq("event_id", event.id);

    const artistIds = (eaRows || []).map(
      (r) => (r as { artist_id: string }).artist_id
    );

    if (artistIds.length > 0) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, username, full_name, avatar_url, genre, city, role")
        .in("id", artistIds);
      eventArtists = (profs || []) as typeof eventArtists;

      const { data: tracks } = await supabase
        .from("tracks")
        .select(
          "id,title,artist_name,audio_url,cover_url,duration_seconds,artist_id"
        )
        .in("artist_id", artistIds)
        .order("play_count", { ascending: false, nullsFirst: false })
        .limit(30);

      for (const t of (tracks || []) as Array<{
        id: string;
        title: string;
        artist_name: string | null;
        audio_url: string | null;
        cover_url: string | null;
        duration_seconds: number | null;
        artist_id: string;
      }>) {
        if (!tracksByArtist[t.artist_id]) tracksByArtist[t.artist_id] = [];
        tracksByArtist[t.artist_id].push({
          id: t.id,
          title: t.title,
          artist_name: t.artist_name,
          audio_url: t.audio_url,
          cover_url: t.cover_url,
          duration_seconds: t.duration_seconds,
        });
      }
    }
  } catch (e) {
    console.error("[event-page] artists fetch failed:", e);
  }

    // ---- Artist merch for this event ----
  let merchItems: Array<{
    id: string;
    artist_id: string;
    title: string;
    description: string | null;
    price_pence: number;
    currency: string;
    image_url: string | null;
    external_url: string | null;
    stock: number | null;
  }> = [];

  try {
    const { data: merchArtistRows } = await supabase
      .from("event_artists")
      .select("artist_id")
      .eq("event_id", event.id);

    const merchArtistIds = (merchArtistRows || []).map(
      (r) => (r as { artist_id: string }).artist_id
    );

    if (merchArtistIds.length > 0) {
      const { data: merch } = await supabase
        .from("merch")
        .select(
          "id,artist_id,title,description,price_pence,currency,image_url,external_url,stock"
        )
        .in("artist_id", merchArtistIds)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(24);
      merchItems = (merch || []) as typeof merchItems;
    }
  } catch (e) {
    console.error("[event-page] merch fetch failed:", e);
  }

  return (
    <div>
      <EventStructuredData event={e} sold={soldByType} />

      <Suspense fallback={null}>
        <ViewTracker eventId={e.id} />
      </Suspense>

      <div className="relative h-[60vh] bg-gray-200">
        {e.hero_image && (
          <img
            src={e.hero_image}
            alt={e.title}
            className="w-full h-full object-cover"
          />
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />

        <div className="absolute bottom-0 left-0 right-0 p-8 max-w-7xl mx-auto">
          <h1
            className="text-5xl md:text-7xl font-bold text-white leading-none uppercase"
            style={{
              fontFamily: "var(--font-antonio)",
            }}
          >
            {e.title}
          </h1>

          <div className="mt-6">
            <InterestButtons
              eventId={e.id}
              initialStatus={myInterest}
              isSignedIn={!!user}
            />
            {goingCount > 0 && (
              <div className="mt-8 bg-white/10 backdrop-blur-sm rounded-2xl p-6 border border-white/20 max-w-2xl">
                <p className="text-white font-semibold mb-3">Who's going</p>
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-3">
                    {friendsGoing.slice(0, 6).map((f) => {
                      const name = f.full_name || f.username || "?";
                      return (
                        <div
                          key={f.id}
                          title={name}
                          className="w-10 h-10 rounded-full bg-black text-white flex items-center justify-center text-sm font-bold border-2 border-white"
                        >
                          {name.charAt(0).toUpperCase()}
                        </div>
                      );
                    })}
                    {goingCount > 6 && (
                      <div className="w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center text-xs font-bold border-2 border-white">
                        +{goingCount - 6}
                      </div>
                    )}
                  </div>
                  <p className="text-white/80 text-sm">
                    {friendsGoing.length > 0
                      ? (friendsGoing[0].full_name || friendsGoing[0].username || "Someone").replace(/^./, (c) => c.toUpperCase()) +
                        (goingCount > 1 ? " and " + (goingCount - 1) + (goingCount - 1 === 1 ? " other " : " others ") : " ") +
                        (goingCount === 1 ? "is" : "are") +
                        " going"
                      : goingCount + " " + (goingCount === 1 ? "person is" : "people are") + " going"}
                  </p>
                </div>
                <a
                  href={`/event/${e.id}/attendees`}
                  className="inline-block mt-3 text-sm text-white/70 underline hover:text-white"
                >
                  See all {goingCount} attendees · {goingCount} going
                </a>
                <SaveButton eventId={event.id} />
              </div>
            )}
            <p className="text-sm text-white/70 mt-3">
                  {interestedCount} interested · {goingCount} going
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-6">
            <FollowButton
              targetType="promoter"
              targetId={e.organizer_id}
              initialCount={0}
              label="Follow organizer"
              variant="light"
            />

            <ShareSheet url={`${SITE_URL}/event/${e.id}`} title={e.title} />

            {e.preview_audio_url && (
              <a
                href={e.preview_audio_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#00FF87] text-black dark:text-white text-sm font-medium rounded-full hover:bg-[#00e67a]"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
                Play Preview
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
          <div className="lg:col-span-2">

            <EventTabs
              activeTab={activeTab}
              tabs={[
                { id: "about", label: "About" },
                { id: "lineup", label: "Lineup" },
                { id: "reviews", label: "Reviews" },
                { id: "good-to-know", label: "Good to Know" },
              ]}
            />
            <div className="flex flex-wrap items-center gap-4 mb-8 text-lg">
              <span className="font-medium">
                {startDate.toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>

              {e.venues && (
                <span>
                  At{" "}
                  <Link
                    href={"/venue/" + e.venues.slug}
                    className="text-black dark:text-white hover:underline"
                  >
                    {e.venues.name}
                  </Link>
                  {e.venues.city ? " · " : ""}{e.venues.city}
                </span>
              )}
            </div>

            {activeTab === "about" && (
              <>
                <h2
                  className="text-3xl font-bold mb-4 uppercase"
                  style={{
                    fontFamily: "var(--font-antonio)",
                  }}
                >
                  About This Event
                </h2>

                <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                  {e.description || "No description yet."}
                </p>
              </>
            )}

          {activeTab === "lineup" && Array.isArray(e.lineup) && e.lineup.length > 0 && (
            <div className="mb-12">
              <h2
                className="text-3xl font-bold mb-4 uppercase"
                style={{ fontFamily: "var(--font-antonio)" }}
              >
                LINEUP
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                {e.lineup.map((artist: { name: string; time?: string; photo?: string; bio?: string }, i: number) => (
                  <div key={i} className="group">
                    {artist.photo && (
                      <div className="relative aspect-square overflow-hidden rounded-2xl mb-3 bg-gray-200 text-transparent text-[1px] leading-none">
                        <img
                          src={artist.photo}
                          alt={artist.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 text-transparent"
                        />
                      </div>
                    )}
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="font-bold text-lg">{artist.name}</h3>
                      {artist.time && (
                        <span className="text-xs text-gray-500 dark:text-gray-400 font-mono">{artist.time}</span>
                      )}
                    </div>
                    {artist.bio && (
                      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{artist.bio}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {activeTab === "reviews" && (
            <ReviewsSection
              eventId={e.id}
              initialReviews={reviews}
              currentUserId={user?.id ?? null}
              canReview={canReview}
            />
          )}

          {activeTab === "good-to-know" && (
          <div className="mb-12">
            <h2 className="text-3xl font-bold mt-12 mb-4 uppercase" style={{ fontFamily: "var(--font-antonio)" }}>
              GOOD TO KNOW
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
              <div>
                <dt className="font-semibold text-gray-900 dark:text-gray-100">Doors open</dt>
                <dd className="text-gray-600 dark:text-gray-400">7:00 PM</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-900 dark:text-gray-100">Event ends</dt>
                <dd className="text-gray-600 dark:text-gray-400">11:00 PM</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-900 dark:text-gray-100">Venue</dt>
                <dd className="text-gray-600 dark:text-gray-400">{e.venues?.name || "TBC"}{e.venues?.city ? ", " + e.venues.city : ""}</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-900 dark:text-gray-100">Age restriction</dt>
                <dd className="text-gray-600 dark:text-gray-400">18+ (ID required)</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-900 dark:text-gray-100">Transport</dt>
                <dd className="text-gray-600 dark:text-gray-400">Nearest station: TBC - Parking: TBC</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-900 dark:text-gray-100">Accessibility</dt>
                <dd className="text-gray-600 dark:text-gray-400">Step-free access - Companion tickets available</dd>
              </div>
            </dl>
          </div>
          )}

            <h2
              className="text-3xl font-bold mt-12 mb-4 uppercase"
              style={{
                fontFamily: "var(--font-antonio)",
              }}
            >
              Ticket Options
            </h2>

            <div className="space-y-3">
              {ticketTypes.map((t) => {
                const face = Number(t.price || 0);
                const onSale = ticketOnSale(t, soldByType);
                return (
                  <div
                    key={t.name}
                    className={`flex items-center justify-between p-4 border border-gray-200 dark:border-gray-800 rounded-lg ${onSale ? "" : "opacity-60"}`}
                  >
                    <div>
                      <p className="font-medium">{t.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {!onSale ? "Sold out" : face > 0 ? `£${face.toFixed(2)} ticket + £${ticketFeeEach(face).toFixed(2)} booking fee` : "Free"}
                      </p>
                    </div>

                    <p className={`font-bold ${onSale ? "" : "line-through text-gray-400"}`}>
                      {face > 0 ? `£${ticketAllIn(face).toFixed(2)}` : "Free"}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="sticky top-24">
              {isSoldOut ? (
                <WaitlistButton eventId={e.id} />
              ) : (
                <div className="bg-gray-50 dark:bg-gray-950 rounded-lg p-8">
                  {onSaleCount > 1 ? "From" : ""}

                  <p
                    className="text-5xl font-bold mb-6"
                    style={{
                      fontFamily: "var(--font-antonio)",
                    }}
                  >
                    {fromAllIn ? `£${fromAllIn.toFixed(2)}` : fromAllIn === null && ticketTypes.length ? "Sold out" : "Free"}
                  </p>
                  {!!fromAllIn && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 -mt-4 mb-6">
                      Price includes the booking fee. No extra charges at checkout.
                    </p>
                  )}

                  <CheckoutLink
                    eventId={e.id}
                    className="block w-full py-4 bg-black text-white text-center font-medium rounded-full hover:bg-gray-800 transition-colors"
                  >
                    Get Tickets
                  </CheckoutLink>

                  {totalCapacity > 0 && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 text-center mt-3">
                      {remainingTickets} of {totalCapacity} tickets remaining
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
        <EventArtists artists={eventArtists} tracksByArtist={tracksByArtist} />
        <EventArtistMerch items={merchItems} />
    </div>
  );
}
