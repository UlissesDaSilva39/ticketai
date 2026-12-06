import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import WritersShell from "@/components/writers/Shell";
import BriefsBoard from "./BriefsBoard";

export const metadata: Metadata = { title: "Briefs · Writers Room" };
export const dynamic = "force-dynamic";

export default async function BriefsPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/writers/briefs");
  return <WritersShell><BriefsBoard /></WritersShell>;
}
