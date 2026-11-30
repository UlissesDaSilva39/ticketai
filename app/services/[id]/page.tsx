import { Suspense } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import ServiceDetail from "./ServiceDetail";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "Service | GRID" };
  const { data } = await createAdminClient().from("service_listings").select("title, description, status").eq("id", id).maybeSingle();
  if (!data || data.status !== "active") return { title: "Service | GRID" };
  return { title: `${data.title} | GRID Services`, description: String(data.description).slice(0, 160) };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-zinc-950" />}>
      <ServiceDetail id={id} />
    </Suspense>
  );
}
