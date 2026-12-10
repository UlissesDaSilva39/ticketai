import type { Metadata } from "next";
import { parseFilters, GENRES } from "@/lib/discover/core";
import { discoverPromoters } from "@/lib/discover/server";
import { followingSet, viewer } from "@/lib/discover/viewer";
import { Empty, Frame, Hero, SearchBar, Tabs } from "@/components/discover/Shell";
import { PersonTile } from "@/components/discover/Cards";

export const metadata: Metadata = { title: "Promoters on GRID", description: "The promoters behind the nights: follow them and pitch for their next line-up." };
export const dynamic = "force-dynamic";

export default async function DiscoverPromoters({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseFilters(await searchParams);
  const [v, people] = await Promise.all([viewer(), discoverPromoters(f).catch(() => [])]);
  const following = await followingSet(v.userId, people.map((p) => p.id));
  return (
    <Frame kind="promoters" f={f} signedIn={v.signedIn}>
      <Hero kind="promoters" f={f} />
      <Tabs kind="promoters" f={f} />
      <SearchBar kind="promoters" f={f} placeholder="Search promoters or nights" chips={["Pro", ...GENRES]} />
      <p className="text-sm text-gray-600 dark:text-gray-400" data-testid="discover-count"><b className="text-gray-900 dark:text-white">{people.length} {people.length === 1 ? "promoter" : "promoters"}</b>{f.city ? ` in ${f.city}` : ""} · featured and Pro first</p>
      {people.length === 0 ? <Empty text="No promoters match yet" cta="List an event" href="/organizer/events/new" /> : <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">{people.map((p) => <PersonTile key={p.id} p={p} kind="promoters" signedIn={v.signedIn} following={following.has(p.id)} />)}</ul>}
    </Frame>
  );
}
