import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import GrowRail from "@/components/messages/GrowRail";
import WritersHub from "./WritersHub";

export const metadata: Metadata = { title: "Writers Room" };
export const dynamic = "force-dynamic";

export default async function WritersPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/writers");
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <div className="hidden lg:block lg:col-span-3"><Sidebar /></div>
        <WritersHub rail={<div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4"><GrowRail /></div>} />
      </div>
    </div>
  );
}
