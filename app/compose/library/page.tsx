import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import LibraryClient from "./LibraryClient";

export const metadata: Metadata = { title: "Parts library · Compose Room", description: "Melodies, chords, bass lines and drums from GRID composers, cleared to use in your track." };
export const dynamic = "force-dynamic";

export default async function PartsLibraryPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/compose/library");
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <div className="hidden lg:block lg:col-span-3"><Sidebar /></div>
        <LibraryClient />
      </div>
    </div>
  );
}
