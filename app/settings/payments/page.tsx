import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";
import PaymentsSettings from "@/components/settings/PaymentsSettings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payments | GRID" };

export default async function Page() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/settings/payments");
  return <PaymentsSettings />;
}
