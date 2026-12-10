import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import SongRoom from "@/app/writers/[id]/SongRoom";
import ConfirmPayment from "@/components/compose/ConfirmPayment";

export const metadata: Metadata = { title: "Track room · Compose Room" };
export const dynamic = "force-dynamic";

export default async function TrackRoomPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ part_session?: string }> }) {
  const { id } = await params;
  const { part_session } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/compose/${id}`);
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-6">{part_session && <ConfirmPayment sessionId={part_session} done={`/compose/${id}`} label="Payment received. Adding the part to your track…" />}<SongRoom id={id} mode="compose" /></div>
    </div>
  );
}
