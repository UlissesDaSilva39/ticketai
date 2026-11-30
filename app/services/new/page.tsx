import { redirect } from "next/navigation";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import ListingEditor from "@/components/services/ListingEditor";
import { EMPTY_LISTING } from "@/lib/services/editor";
import { isCategory } from "@/lib/services/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sell a service | GRID" };

export default async function NewServicePage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/services/new");
  const { category } = await searchParams;
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-8 sm:py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <Link href="/services" className="text-xs font-semibold text-gray-500 hover:text-emerald-600">← GRID Services</Link>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-3">Sell your service</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1 mb-8">Free to list. Buyers pay up front and GRID holds the money until the job is done, so you always get paid.</p>
        <ListingEditor initial={{ ...EMPTY_LISTING, category: isCategory(category) ? category : EMPTY_LISTING.category, mode: category === "dj" ? "onsite" : EMPTY_LISTING.mode }} />
      </div>
    </div>
  );
}
