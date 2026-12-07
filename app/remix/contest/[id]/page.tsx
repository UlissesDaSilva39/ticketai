import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import RemixShell from "@/components/remix/Shell";
import ContestView from "./ContestView";

export const metadata: Metadata = { title: "Remix contest · GRID Remix" };
export const dynamic = "force-dynamic";

export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/remix/contest/${id}`);
  return <RemixShell><ContestView id={id} /></RemixShell>;
}
