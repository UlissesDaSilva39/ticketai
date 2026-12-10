import type { Metadata } from "next";
import { parseFilters, GENRES } from "@/lib/discover/core";
import { discoverArtists } from "@/lib/discover/server";
import { followingSet, viewer } from "@/lib/discover/viewer";
import { Empty, Frame, Hero, SearchBar, Tabs } from "@/components/discover/Shell";
import { PersonTile } from "@/components/discover/Cards";

export const metadata: Metadata = { title: "Artists on GRID", description: "Book, follow and work with DJs, singers, producers and session players on GRID." };
export const dynamic = "force-dynamic";

export default async function DiscoverArtists({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseFilters(await searchParams);
  const [v, people] = await Promise.all([viewer(), discoverArtists(f).catch(() => [])]);
  const following = await followingSet(v.userId, people.map((p) => p.id));
  return (
    <Frame kind="artists" f={f} signedIn={v.signedIn}>
      <Hero kind="artists" f={f} />
      <Tabs kind="artists" f={f} />
      <SearchBar kind="artists" f={f} placeholder="Search by name, genre or skill" chips={["Available to book", "Pro", ...GENRES]} />
      <p className="text-sm text-gray-600 dark:text-gray-400" data-testid="discover-count"><b className="text-gray-900 dark:text-white">{people.length} {people.length === 1 ? "artist" : "artists"}</b>{f.city ? ` in ${f.city}` : ""} · featured and Pro first</p>
      {people.length === 0 ? <Empty text="No artists match yet" cta="Set up my press kit" href="/epk" /> : <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">{people.map((p) => <PersonTile key={p.id} p={p} kind="artists" signedIn={v.signedIn} following={following.has(p.id)} />)}</ul>}
    </Frame>
  );
}
