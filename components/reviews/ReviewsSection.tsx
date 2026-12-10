import { Award } from "lucide-react";
import { ratingsFor, reviewsAbout } from "@/lib/reviews/server";
import Stars from "./Stars";
import ReviewList from "./ReviewList";

/** Reviews about a person (as a seller), with rating summary and their buyer rating. Server component. */
export default async function ReviewsSection({ personId, ownerName, viewerId, card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm" }: { personId: string; ownerName: string; viewerId: string | null; card?: string }) {
  const [ratings, reviews] = await Promise.all([ratingsFor([personId]), reviewsAbout(personId, "buyer_to_seller", viewerId, 20)]);
  const r = ratings.get(personId);
  if (!r || (!r.seller.count && !r.buyer.count)) return null;
  const s = r.seller;
  return (
    <section aria-labelledby="reviews-h" className={`${card} p-5`} data-testid="reviews-section">
      <h2 id="reviews-h" className="font-bold text-gray-900 dark:text-white">Reviews</h2>
      <div className="mt-3 grid md:grid-cols-[200px_1fr] gap-6">
        <div>
          {s.count ? (
            <>
              <p className="text-4xl font-bold text-gray-900 dark:text-white" data-testid="rating-avg">{s.avg.toFixed(1)}</p>
              <Stars n={s.avg} />
              <p className="text-sm text-gray-500 mt-1">{s.count} review{s.count === 1 ? "" : "s"} · all verified</p>
              {s.topRated && <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-1 text-xs font-bold"><Award className="w-3.5 h-3.5" aria-hidden="true" />Top rated</p>}
              <div className="mt-3 space-y-1 text-xs" aria-label="Rating breakdown">
                {s.dist.map((c, i) => (
                  <div key={i} className="flex items-center gap-2"><span className="w-3">{5 - i}</span><span className="flex-1 h-2 rounded-full bg-gray-100 dark:bg-zinc-800"><span className="block h-2 rounded-full bg-amber-400" style={{ width: `${s.count ? (c / s.count) * 100 : 0}%` }} /></span><span className="w-5 text-right text-gray-500">{c}</span></div>
                ))}
              </div>
              {s.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{s.tags.map((t) => <span key={t.tag} className="rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 px-2 py-1 text-[11px] font-bold">{t.tag} ({t.n})</span>)}</div>}
            </>
          ) : <p className="text-sm text-gray-500">No seller reviews yet.</p>}
          {r.buyer.count > 0 && <p className="mt-4 text-xs text-gray-500" data-testid="buyer-rating">Also as a buyer: <b>{r.buyer.avg.toFixed(1)} ★ ({r.buyer.count})</b></p>}
        </div>
        <ReviewList reviews={reviews} ownerName={ownerName.split(" ")[0]} signedIn={!!viewerId} />
      </div>
    </section>
  );
}
