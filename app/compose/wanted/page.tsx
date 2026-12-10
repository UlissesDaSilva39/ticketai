import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import ConfirmPayment from "@/components/compose/ConfirmPayment";
import WantedClient from "./WantedClient";

export const metadata: Metadata = { title: "Parts wanted · Compose Room", description: "Get paid to play on other people's tracks: fees held by GRID, split share included." };
export const dynamic = "force-dynamic";

export default async function PartsWantedPage({ searchParams }: { searchParams: Promise<{ posted?: string; cancelled?: string }> }) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/compose/wanted");
  const { posted, cancelled } = await searchParams;
  const notice = posted ? <ConfirmPayment sessionId={posted} done="/compose/wanted?mine=1" label="Payment received. Posting your request…" />
    : cancelled ? <p role="status" className="rounded-xl bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-200 px-4 py-3 text-sm">Payment cancelled. Your request wasn&apos;t posted.</p> : null;
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <div className="hidden lg:block lg:col-span-3"><Sidebar /></div>
        <WantedClient notice={notice} />
      </div>
    </div>
  );
}
