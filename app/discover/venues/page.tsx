import type { Metadata } from "next";
import { parseFilters } from "@/lib/discover/core";
import { discoverVenueMembers, discoverVenuePlaces } from "@/lib/discover/server";
import { followingSet, viewer } from "@/lib/discover/viewer";
import { Empty, Frame, Hero, SearchBar, Tabs } from "@/components/discover/Shell";
import { PersonTile, PlaceTile } from "@/components/discover/Cards";

export const metadata: Metadata = { title: "Venues on GRID", description: "Clubs, bars and halls on GRID, with what's on next." };
export const dynamic = "force-dynamic";

export default async function DiscoverVenues({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseFilters(await searchParams);
  const [v, members, places] = await Promise.all([viewer(), discoverVenueMembers(f).catch(() => []), discoverVenuePlaces(f).catch(() => [])]);
  const following = await followingSet(v.userId, members.map((p) => p.id));
  return (
    <Frame kind="venues" f={f} signedIn={v.signedIn}>
      <Hero kind="venues" f={f} />
      <Tabs kind="venues" f={f} />
      <SearchBar kind="venues" f={f} placeholder="Search venues" chips={["Pro"]} />
      {members.length === 0 && places.length === 0 ? <Empty text="No venues match yet" cta="List my venue" href="/venues/join" /> : (
        <>
          {members.length > 0 && <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4" aria-label="Venues on GRID">{members.map((p) => <PersonTile key={p.id} p={p} kind="venues" signedIn={v.signedIn} following={following.has(p.id)} />)}</ul>}
          {places.length > 0 && <section aria-label="Venue listings"><h2 className="font-bold text-gray-900 dark:text-white mb-2">Venue listings</h2><ul className="space-y-3">{places.map((p) => <PlaceTile key={p.id} v={p} />)}</ul></section>}
        </>
      )}
    </Frame>
  );
}
