import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import PromoPost from "@/components/messages/PromoPost";
import GrowRail from "@/components/messages/GrowRail";
import MiniMix from "@/components/notifications/MiniMix";
import WhatsNew from "@/components/notifications/WhatsNew";
import NewsToast, { type Toast } from "@/components/notifications/NewsToast";
import PaymentsHub, { ProtectionCard } from "./PaymentsHub";

// Payments: each member's real balance, held payments and payouts (replaces a demo page
// that showed the same made-up numbers to everyone).
export const metadata: Metadata = { title: "Payments" };
export const dynamic = "force-dynamic";

const TOASTS: Toast[] = [
  { title: "Get paid for your skills", body: "Offer mixing, DJ sets or vocals as a GRID Service. Money is held safely until you deliver.", cta: "Offer a service", href: "/services/new" },
  { title: "Sell tickets to a live Session", body: "Host a paid masterclass or A&R session and keep 90% of ticket sales.", cta: "Host a session", href: "/sessions/new" },
  { title: "Earn from your tracks", body: "License your music for creators, brands and sync, paid through GRID.", cta: "License a track", href: "/licensing?tab=sell" },
];

export default async function PaymentsPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/payments");

  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <div className="hidden lg:block lg:col-span-3"><Sidebar /></div>
        <main className="col-span-12 lg:col-span-6 min-w-0"><PaymentsHub /></main>
        <aside className="col-span-12 lg:col-span-3 space-y-4 min-w-0" aria-label="More on GRID">
          <ProtectionCard />
          <PromoPost compact />
          <MiniMix />
          <WhatsNew />
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4"><GrowRail /></div>
        </aside>
      </div>
      <NewsToast items={TOASTS} storageKey="grid:news-toast:payments" />
    </div>
  );
}
