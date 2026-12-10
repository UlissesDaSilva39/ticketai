import type { Metadata } from "next";
import { parseFilters, GENRES } from "@/lib/discover/core";
import { discoverEvents } from "@/lib/discover/server";
import { viewer } from "@/lib/discover/viewer";
import { Empty, Frame, Hero, SearchBar, Tabs } from "@/components/discover/Shell";
import { EventTile } from "@/components/discover/Cards";

export const metadata: Metadata = { title: "What's on: events near you", description: "Live music events from GRID promoters and venues: tickets, line-ups and who's going." };
export const dynamic = "force-dynamic";

export default async function DiscoverEvents({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseFilters(await searchParams);
  const [v, events] = await Promise.all([viewer(), discoverEvents(f).catch(() => [])]);
  return (
    <Frame kind="events" f={f} signedIn={v.signedIn}>
      <Hero kind="events" f={f} quick={[{ label: "Tonight", change: { when: "tonight" } }, { label: "This weekend", change: { when: "weekend" } }, { label: "Next 30 days", change: { when: "30d" } }, { label: "Free", change: { price: "free" } }, { label: "Under £20", change: { price: "under20" } }]} />
      <Tabs kind="events" f={f} />
      <SearchBar kind="events" f={f} placeholder="Search events, artists or venues" chips={GENRES} />
      <p className="text-sm text-gray-600 dark:text-gray-400" data-testid="discover-count"><b className="text-gray-900 dark:text-white">{events.length} event{events.length === 1 ? "" : "s"}</b>{f.city ? ` in ${f.city}` : ""} · soonest first</p>
      {events.length === 0 ? <Empty text="No events match yet" cta="List an event" href="/organizer/events/new" /> : <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">{events.map((e) => <EventTile key={e.id} e={e} />)}</ul>}
    </Frame>
  );
}
