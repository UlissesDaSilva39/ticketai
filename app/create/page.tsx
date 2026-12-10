import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import CreateStudio from "@/components/create/CreateStudio";

export const metadata: Metadata = { title: "Create content | GRID" };
export const dynamic = "force-dynamic";

export default async function CreatePage() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/create");
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f4f2ee] dark:bg-black" />}>
      <CreateStudio />
    </Suspense>
  );
}
