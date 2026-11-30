import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth/require-admin";
import MessageList from "./MessageList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Messages | GRID admin" };

export default async function AdminMessagesPage() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/admin/messages");
  if (!(await isAdmin(user.id))) redirect("/unauthorized");
  const { data, error } = await createAdminClient()
    .from("contact_messages")
    .select("id, name, email, topic, message, status, user_id, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-10 px-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Contact messages</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1">Messages sent from the Contact page. Reply by email, then mark them replied.</p>
        {error ? <p className="mt-6 text-gray-600">Messages aren&apos;t set up yet (run the contact messages database script).</p> : <MessageList rows={data ?? []} />}
      </div>
    </div>
  );
}
