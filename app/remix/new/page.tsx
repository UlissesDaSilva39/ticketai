import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import RemixShell from "@/components/remix/Shell";
import NewRemixTrack from "./NewRemixTrack";

export const metadata: Metadata = { title: "Open a track for remixes · GRID Remix" };
export const dynamic = "force-dynamic";

export default async function NewRemixPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/remix/new");
  return <RemixShell><NewRemixTrack /></RemixShell>;
}
