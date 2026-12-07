import { redirect } from "next/navigation";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { Ban, Download, Trash2 } from "lucide-react";
import BlockedList from "@/components/privacy/BlockedList";
import DeleteAccount from "@/components/privacy/DeleteAccount";

export const dynamic = "force-dynamic";

export default async function Page() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-6 py-6 grid grid-cols-12 gap-6">
        <nav aria-label="Your library" className="col-span-12 lg:col-span-3">
          <Sidebar />
        </nav>

        <main className="col-span-12 lg:col-span-9 space-y-6">
          <h1 className="text-4xl font-bold uppercase mb-2" style={{ fontFamily: "var(--font-antonio)" }}>Privacy</h1>
          <Link href="/settings" className="text-sm text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white">&larr; Back to settings</Link>
          <section aria-labelledby="blocked-h" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6">
            <h2 id="blocked-h" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><Ban className="w-5 h-5 text-emerald-600" aria-hidden="true" />Blocked accounts</h2>
            <p className="text-sm text-gray-500 mt-1 mb-3">People you block can&apos;t message you, connect with you, follow you or see your profile and posts. They aren&apos;t told.</p>
            <BlockedList />
          </section>
          <section aria-labelledby="export-h" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6">
            <h2 id="export-h" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><Download className="w-5 h-5 text-emerald-600" aria-hidden="true" />Download my data</h2>
            <p className="text-sm text-gray-500 mt-1">Get a copy of everything GRID holds about you: your profile, posts, comments, messages, connections, events, tickets, orders, listings, royalties and settings. It downloads as one file (JSON) that you can keep or move to another service.</p>
            <a href="/api/me/export" download className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white"><Download className="w-4 h-4" aria-hidden="true" />Download my data</a>
            <p className="text-xs text-gray-500 mt-3">Payment card details are held by Stripe, not GRID. Read more in our <Link href="/privacy" className="underline hover:text-emerald-700">Privacy Policy</Link>.</p>
          </section>
          <section aria-labelledby="delete-h" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6" data-testid="delete-account">
            <h2 id="delete-h" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><Trash2 className="w-5 h-5 text-red-600" aria-hidden="true" />Delete my account</h2>
            <p className="text-sm text-gray-500 mt-1">Permanently remove your GRID account, profile and content. You&apos;ll be signed out straight away.</p>
            <DeleteAccount />
          </section>
        </main>
      </div>
    </div>
  );
}

