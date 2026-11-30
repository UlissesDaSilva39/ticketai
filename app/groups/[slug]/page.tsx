import type { Metadata } from "next";
import { Suspense } from "react";
import { loadGroup } from "@/lib/groups/server";
import GroupView from "./GroupView";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const g = await loadGroup(slug).catch(() => null);
  if (!g) return { title: "Group | GRID" };
  return {
    title: `${g.name} | GRID Groups`,
    description: g.description.slice(0, 160),
    openGraph: { title: `${g.name} on GRID`, description: g.description.slice(0, 160) },
  };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-zinc-950" />}>
      <GroupView slug={slug} />
    </Suspense>
  );
}
