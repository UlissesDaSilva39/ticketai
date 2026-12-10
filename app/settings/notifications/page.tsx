import { redirect } from "next/navigation";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import NotificationSettingsForm from "@/components/trust/NotificationSettingsForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Notification settings",
  description: "Choose which notifications you receive, in the app and by email.",
};

export default async function NotificationSettingsPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <Link href="/settings" className="text-sm text-gray-500 hover:underline">
        ← Back to settings
      </Link>
      <h1 className="text-3xl font-bold mt-4">Notifications</h1>
      <p className="text-gray-600 mt-2 mb-8">
        Choose what you want to hear about, in the app and by email, separately.
      </p>

      <NotificationSettingsForm />
    </div>
  );
}
