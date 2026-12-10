import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { caseRef, parseCaseRef } from "@/lib/problems/core";
import { caseView } from "@/lib/problems/server";
import CaseView from "@/components/problems/CaseView";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ ref: string }> }) {
  const no = parseCaseRef((await params).ref);
  return { title: no ? `Case ${caseRef(no)} | GRID` : "Case | GRID" };
}

// The case page for its buyer or seller.
export default async function CasePage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/problems/${ref}`)}`);
  const no = parseCaseRef(ref);
  const d = no ? await caseView(no, user.id) : null;
  if (!d) notFound();
  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-[calc(100vh-56px)] px-4 py-6">
      <div className="mx-auto max-w-3xl space-y-3">
        <Link href="/orders/problems" className="text-sm text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white">&larr; Problems &amp; disputes</Link>
        <CaseView d={JSON.parse(JSON.stringify(d))} />
      </div>
    </div>
  );
}
