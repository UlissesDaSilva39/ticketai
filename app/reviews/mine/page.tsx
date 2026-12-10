import Link from "next/link";
import { redirect } from "next/navigation";
import { Star } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { KIND_LABEL, ago } from "@/lib/reviews/core";
import { reviewsAbout, reviewsBy, toReview, writeHref } from "@/lib/reviews/server";
import ReviewList from "@/components/reviews/ReviewList";
import Stars from "@/components/reviews/Stars";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reviews | GRID" };

const TABS = [["todo", "To review"], ["about", "About me"], ["buyer", "As a buyer"], ["written", "Written by me"]] as const;

export default async function MyReviewsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: t } = await searchParams;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect("/login?redirect=/reviews/mine");
  const tab = TABS.some(([id]) => id === t) ? t! : "todo";
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5";
  const todo = tab === "todo" ? await toReview(user.id) : [];
  const about = tab === "about" ? await reviewsAbout(user.id, "buyer_to_seller", user.id, 50) : tab === "buyer" ? await reviewsAbout(user.id, "seller_to_buyer", user.id, 50) : [];
  const written = tab === "written" ? await reviewsBy(user.id) : [];
  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-[calc(100vh-56px)] px-4 py-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <Link href="/orders" className="text-sm text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white">&larr; My orders</Link>
        <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: "var(--font-antonio)" }}>Reviews</h1>
        <nav className="flex flex-wrap gap-2" aria-label="Reviews">
          {TABS.map(([id, label]) => <Link key={id} href={id === "todo" ? "/reviews/mine" : `/reviews/mine?tab=${id}`} aria-current={tab === id ? "page" : undefined} className={`rounded-full px-4 py-2 text-sm font-bold ${tab === id ? "bg-emerald-600 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 bg-white dark:bg-zinc-900"}`}>{label}</Link>)}
        </nav>
        {tab === "todo" && (
          <section className={card} data-testid="to-review">
            {todo.length === 0 ? <p className="text-sm text-gray-500">Nothing to review right now. We&apos;ll ask you when an order completes.</p> : (
              <ul className="divide-y divide-gray-100 dark:divide-zinc-800">
                {todo.map((o) => (
                  <li key={`${o.kind}-${o.id}-${o.direction}`} className="py-3 flex flex-wrap items-center gap-3">
                    <span className="flex-1 min-w-0"><b className="text-gray-900 dark:text-white">{o.title}</b><span className="block text-xs text-gray-500">{KIND_LABEL[o.kind]} · {o.direction === "buyer_to_seller" ? `from ${o.otherName}` : `rate ${o.otherName} as a buyer`}</span></span>
                    <span className="flex gap-0.5" aria-label="Quick rating">{[1, 2, 3, 4, 5].map((i) => <Link key={i} href={o.href.startsWith("/reviews") ? writeHref(o.kind, o.id, i) : o.href} aria-label={`${i} star${i === 1 ? "" : "s"}`}><Star className="w-6 h-6 text-gray-300 hover:fill-amber-400 hover:text-amber-400" aria-hidden="true" /></Link>)}</span>
                    <Link href={o.href} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-1.5">{o.direction === "buyer_to_seller" ? "Review" : "Rate buyer"}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {(tab === "about" || tab === "buyer") && <section className={card}><p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{tab === "about" ? "What buyers say about you. You can reply once, publicly, to each review." : "How sellers rated you as a buyer."}</p><ReviewList reviews={about} ownerName="you" signedIn /></section>}
        {tab === "written" && (
          <section className={card}>
            {written.length === 0 ? <p className="text-sm text-gray-500">You haven&apos;t written any reviews yet.</p> : (
              <ul className="divide-y divide-gray-100 dark:divide-zinc-800">
                {written.map((r) => (
                  <li key={r.id} className="py-3 text-sm">
                    <p className="flex flex-wrap items-center gap-2"><Stars n={r.rating} /><b>{r.item_title}</b><span className="text-xs text-gray-500">{r.direction === "buyer_to_seller" ? `for ${r.subjectName}` : `${r.subjectName} as a buyer`} · {ago(r.created_at)}</span>{r.status === "removed" && <span className="text-xs font-bold text-red-600">Removed by GRID</span>}</p>
                    {r.body && <p className="mt-1 text-gray-700 dark:text-gray-300">{r.body}</p>}
                    {r.reply && <p className="mt-1 ml-4 border-l-2 border-emerald-200 pl-3 text-gray-600 dark:text-gray-400"><b className="text-xs block">Reply</b>{r.reply}</p>}
                    {r.canEdit && <Link href={writeHref(r.order_kind, r.order_id)} className="mt-1 inline-block text-xs font-bold text-emerald-700">Edit (48 hours)</Link>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
