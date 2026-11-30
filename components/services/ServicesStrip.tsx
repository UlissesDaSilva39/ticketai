import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import ServiceCard from "@/components/services/ServiceCard";
import { CATEGORIES, type Package, type ServiceCategory } from "@/lib/services/catalog";
import { LISTING_CARD_COLS, badgesFor, fromPrice, sellersById } from "@/lib/services/server";

/** Real GRID Services listings for a category, shown on the existing DJs / Producers / Studio pages. */
export default async function ServicesStrip({ category, title }: { category: ServiceCategory; title?: string }) {
  const { data, error } = await createAdminClient().from("service_listings").select(LISTING_CARD_COLS).eq("status", "active").eq("category", category).order("rating_avg", { ascending: false }).limit(6);
  const rows = error ? [] : data ?? [];
  const sellers = await sellersById(rows.map((r) => r.seller_id));
  return (
    <section aria-labelledby={`svc-${category}`} className="my-10 rounded-3xl bg-gray-50 dark:bg-zinc-900/60 border border-gray-200 dark:border-zinc-800 p-5 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">GRID Services</p>
          <h2 id={`svc-${category}`} className="text-2xl font-bold text-gray-900 dark:text-white">{title ?? `Hire ${CATEGORIES[category].plural.toLowerCase()}`}</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">Clear prices, real reviews, payment held until the job&apos;s done.</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/services/new?category=${category}`} className="px-4 py-2 rounded-full text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">Offer your services</Link>
          <Link href={`/services?category=${category}`} className="px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">See all</Link>
        </div>
      </div>
      {rows.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => (
            <li key={r.id} className="flex">
              <ServiceCard s={{ id: r.id, category: r.category, specialty: r.specialty, title: r.title, mode: r.mode, city: r.city, coverUrl: r.cover_url, fromPence: fromPrice(r.packages as Package[]), rating: Number(r.rating_avg), ratingCount: r.rating_count, badges: badgesFor(r), seller: sellers.get(r.seller_id) ?? null }} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-600 dark:text-gray-400">Be one of the first {CATEGORIES[category].plural.toLowerCase()} on GRID Services.</p>
      )}
    </section>
  );
}
