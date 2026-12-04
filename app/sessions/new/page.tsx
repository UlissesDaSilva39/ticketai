import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { hostListings } from "@/lib/live/host-listings";
import { isSessionFormat } from "@/lib/live/sessions";
import GoLiveForm from "@/app/live/new/GoLiveForm";
import { canSellTickets } from "@/lib/live/session-pay";

export const dynamic = "force-dynamic";
export const metadata = { title: "Host a session | GRID Sessions" };

export default async function HostSessionPage({ searchParams }: { searchParams: Promise<{ format?: string }> }) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent("/sessions/new")}`);
  const { format } = await searchParams;
  const [listings, canSell] = await Promise.all([hostListings(supabase, user.id), canSellTickets(user.id).catch(() => false)]);
  return <GoLiveForm listings={listings} sessionMode={{ format: isSessionFormat(format) ? format : "masterclass", canSellTickets: canSell }} />;
}
