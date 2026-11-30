import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import ListingEditor from "@/components/services/ListingEditor";
import { EMPTY_LISTING } from "@/lib/services/editor";
import { TIERS, type Addon, type Package } from "@/lib/services/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit service | GRID" };

export default async function EditServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/services/${id}/edit`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: l } = await createAdminClient().from("service_listings").select("*").eq("id", id).maybeSingle();
  if (!l || l.seller_id !== user.id || l.status === "deleted") notFound();
  const pkgs = l.packages as Package[];
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-8 sm:py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <Link href={`/services/${id}`} className="text-xs font-semibold text-gray-500 hover:text-emerald-600">← Back to listing</Link>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-3 mb-8">Edit service</h1>
        <ListingEditor
          initial={{
            id,
            category: l.category,
            specialty: l.specialty,
            title: l.title,
            description: l.description,
            genres: l.genres ?? [],
            mode: l.mode,
            city: l.city ?? "",
            travel_km: String(l.travel_km ?? 25),
            equipment: l.equipment ?? "",
            cover_url: l.cover_url,
            portfolio: (l.portfolio as string[]).length ? (l.portfolio as string[]) : [""],
            faq: l.faq as { q: string; a: string }[],
            packages: TIERS.map((t, i) => {
              const p = pkgs.find((x) => x.tier === t.id);
              const d = EMPTY_LISTING.packages[i];
              return p
                ? { tier: t.id, on: true, name: p.name, price: (p.price_pence / 100).toString(), delivery_days: String(p.delivery_days), revisions: String(p.revisions), hours: String(p.hours), includes: p.includes.join("\n") }
                : { ...d, on: false };
            }),
            addons: (l.addons as Addon[]).map((a) => ({ name: a.name, price: (a.price_pence / 100).toString() })),
            cancellation: l.cancellation,
          }}
        />
      </div>
    </div>
  );
}
