import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import SongRoom from "./SongRoom";
import { isComposeTrack } from "@/lib/compose/server";
import { UUID } from "@/lib/privacy/blocks";

export const metadata: Metadata = { title: "Song room · Writers Room" };
export const dynamic = "force-dynamic";

export default async function SongRoomPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/writers/${id}`);
  // Compose Room tracks open in the Compose Room (links in notifications and the feed point here too).
  if (UUID.test(id) && (await isComposeTrack(id))) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") q.set(k, v);
    redirect(`/compose/${id}${q.size ? `?${q}` : ""}`);
  }
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-6"><SongRoom id={id} /></div>
    </div>
  );
}
