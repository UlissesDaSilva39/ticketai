import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { hostListings } from "@/lib/live/host-listings";
import { isSessionFormat } from "@/lib/live/sessions";
import GoLiveForm from "@/app/live/new/GoLiveForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Host a session | GRID Sessions" };

export default async function HostSessionPage({ searchParams }: { searchParams: Promise<{ format?: string }> }) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent("/sessions/new")}`);
  const { format } = await searchParams;
  return <GoLiveForm listings={await hostListings(supabase, user.id)} session={{ format: isSessionFormat(format) ? format : "masterclass" }} />;
}
