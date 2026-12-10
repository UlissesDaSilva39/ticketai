import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import SongRoom from "@/app/writers/[id]/SongRoom";

export const metadata: Metadata = { title: "Track room · Compose Room" };
export const dynamic = "force-dynamic";

export default async function TrackRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/compose/${id}`);
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-6"><SongRoom id={id} mode="compose" /></div>
    </div>
  );
}
