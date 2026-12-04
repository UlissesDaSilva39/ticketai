import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { hostListings } from "@/lib/live/host-listings";
import GoLiveForm from "./GoLiveForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Go live | GRID LIVE" };

export default async function GoLivePage() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent("/live/new")}`);

  // The host's own products they can pin during the live.
  return <GoLiveForm listings={await hostListings(supabase, user.id)} />;
}
