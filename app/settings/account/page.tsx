import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";
import AccountSettings from "@/components/settings/AccountSettings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account | GRID" };

export default async function Page() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/settings/account");
  return <AccountSettings />;
}
