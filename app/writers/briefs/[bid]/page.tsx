import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import WritersShell from "@/components/writers/Shell";
import BriefView from "./BriefView";

export const metadata: Metadata = { title: "Brief · Writers Room" };
export const dynamic = "force-dynamic";

export default async function BriefPage({ params }: { params: Promise<{ bid: string }> }) {
  const { bid } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/writers/briefs/${bid}`);
  return <WritersShell><BriefView bid={bid} /></WritersShell>;
}
