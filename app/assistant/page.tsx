import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { entitlement } from "@/lib/entitlements/server";
import { aiEnabled } from "@/lib/support/claude";
import { usedToday } from "@/lib/assistants/server";
import AssistantStudio from "@/components/assistant/AssistantStudio";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI assistants | GRID" };

export default async function AssistantPage() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect("/login?redirect=/assistant");
  const [allowance, used] = await Promise.all([entitlement(user.id, "ai_drafts_per_day").then(Number).catch(() => 5), usedToday(user.id).catch(() => 0)]);
  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-6 py-6 grid grid-cols-12 gap-6">
        <nav aria-label="Your library" className="col-span-12 lg:col-span-3 hidden lg:block"><Sidebar /></nav>
        <main className="col-span-12 lg:col-span-9 space-y-4">
          <div>
            <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: "var(--font-antonio)" }}>AI assistants</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400 max-w-2xl">Career, Booking and Marketing helpers that write drafts for you, using your GRID profile.</p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 px-3 py-1 rounded-full"><ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />They only draft. Nothing is posted, sent or paid for until you check it and confirm.</p>
          </div>
          <AssistantStudio left={Math.max(0, allowance - used)} allowance={allowance} enabled={aiEnabled()} />
        </main>
      </div>
    </div>
  );
}
