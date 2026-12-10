import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import CreateReel from "@/components/reels/CreateReel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create a reel | GRID" };

export default async function NewReelPage() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect("/login?redirect=/reels/new");
  return <CreateReel />;
}
