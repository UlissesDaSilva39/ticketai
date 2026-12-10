import type { Metadata } from "next";
import { parseFilters } from "@/lib/discover/core";
import { discoverLabels } from "@/lib/discover/server";
import { viewer } from "@/lib/discover/viewer";
import { Empty, Frame, Hero, SearchBar, Tabs } from "@/components/discover/Shell";
import { LabelRow } from "@/components/discover/Cards";

export const metadata: Metadata = { title: "Record labels on GRID", description: "See who labels sign and send your demo straight to their A&R, with a guaranteed reply." };
export const dynamic = "force-dynamic";

export default async function DiscoverLabels({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseFilters(await searchParams);
  const [v, labels] = await Promise.all([viewer(), discoverLabels(f).catch(() => [])]);
  return (
    <Frame kind="labels" f={f} signedIn={v.signedIn}>
      <Hero kind="labels" f={f} />
      <Tabs kind="labels" f={f} />
      <SearchBar kind="labels" f={f} placeholder="Search labels" chips={["Taking demos"]} />
      {labels.length === 0 ? <Empty text="No labels match yet" cta="Start taking demos" href="/promote?tab=review" /> : <ul className="space-y-3">{labels.map((l) => <LabelRow key={l.key} l={l} signedIn={v.signedIn} />)}</ul>}
    </Frame>
  );
}
