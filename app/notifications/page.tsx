import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";
import NotificationsList, { type NotificationRow } from "./NotificationsList";
import { Sidebar } from "@/components/sidebar/Sidebar";
import PromoPost from "@/components/messages/PromoPost";
import GrowRail from "@/components/messages/GrowRail";
import MiniMix from "@/components/notifications/MiniMix";
import WhatsNew from "@/components/notifications/WhatsNew";
import NewsToast from "@/components/notifications/NewsToast";

// Real notifications (table: notifications). Replaces a hard-coded mock-up.
export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/notifications");

  const { data } = await supabase
    .from("notifications")
    .select("id, type, title, body, href, read_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <div className="hidden lg:block lg:col-span-3"><Sidebar /></div>
        <main className="col-span-12 lg:col-span-6 min-w-0">
          <NotificationsList initial={(data ?? []) as NotificationRow[]} />
        </main>
        <aside className="col-span-12 lg:col-span-3 space-y-4 min-w-0" aria-label="More on GRID">
          <PromoPost compact />
          <MiniMix />
          <WhatsNew />
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4"><GrowRail /></div>
        </aside>
      </div>
      <NewsToast />
    </div>
  );
}
