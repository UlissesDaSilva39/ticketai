import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import RemixShell from "@/components/remix/Shell";
import TrackView from "./TrackView";

export const metadata: Metadata = { title: "Open for remixes · GRID Remix" };
export const dynamic = "force-dynamic";

export default async function RemixTrackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/remix/track/${id}`);
  return <RemixShell wide><TrackView id={id} /></RemixShell>;
}
