import type { Metadata } from "next";
import { parseFilters, GENRES } from "@/lib/discover/core";
import { discoverFestivals } from "@/lib/discover/server";
import { viewer } from "@/lib/discover/viewer";
import { Empty, Frame, Hero, SearchBar, Tabs } from "@/components/discover/Shell";
import { EventTile } from "@/components/discover/Cards";

export const metadata: Metadata = { title: "Festivals: line-ups and dates", description: "Music festivals listed on GRID: dates, line-ups and tickets." };
export const dynamic = "force-dynamic";

export default async function DiscoverFestivals({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseFilters(await searchParams);
  const [v, events] = await Promise.all([viewer(), discoverFestivals(f).catch(() => [])]);
  return (
    <Frame kind="festivals" f={f} signedIn={v.signedIn}>
      <Hero kind="festivals" f={f} quick={[{ label: "Next 30 days", change: { when: "30d" } }, { label: "Free", change: { price: "free" } }, { label: "Under £20", change: { price: "under20" } }]} />
      <Tabs kind="festivals" f={f} />
      <SearchBar kind="festivals" f={f} placeholder="Search festivals or artists" chips={GENRES} />
      {events.length === 0 ? <Empty text="No festivals listed yet" cta="List a festival" href="/organizer/events/new" /> : <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">{events.map((e) => <EventTile key={e.id} e={e} />)}</ul>}
    </Frame>
  );
}
