import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import WritersShell from "@/components/writers/Shell";
import FindWriters from "./FindWriters";

export const metadata: Metadata = { title: "Find co-writers · Writers Room" };
export const dynamic = "force-dynamic";

export default async function FindPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/writers/find");
  return <WritersShell><FindWriters /></WritersShell>;
}
