import { createServerSupabase } from "@/lib/supabase/server";
import ReelsPlayer from "@/components/reels/ReelsPlayer";
import { isReelTab } from "@/lib/reels/core";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "GRID Reels | Short music videos you can shop",
  description: "Short videos from artists, producers and DJs on GRID. Watch, follow, tip and buy the beat, merch or tickets straight from the video.",
};

// GRID Reels: anyone can watch; liking, following, tipping and buying need an account.
export default async function ReelsPage({ searchParams }: { searchParams: Promise<{ tab?: string; r?: string }> }) {
  const { tab, r } = await searchParams;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  const start = r && /^[0-9a-f-]{36}$/i.test(r) ? r : null;
  return <ReelsPlayer key={start ?? "all"} initialTab={isReelTab(tab) ? tab : "foryou"} start={start} signedIn={!!user} />;
}
