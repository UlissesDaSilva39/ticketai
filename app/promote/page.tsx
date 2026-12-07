import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import PromoteHub from "./PromoteHub";

export const metadata: Metadata = { title: "Promote your music" };
export const dynamic = "force-dynamic";

// Promote your music: artists pitch to real curators, A&Rs, radio and press on GRID
// (reply in 7 days or a refund); reviewers get paid 50% of every pitch.
// Replaces a demo page that showed made-up curators and fake credits.
export default async function PromotePage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/promote");
  return <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]"><PromoteHub /></div>;
}
