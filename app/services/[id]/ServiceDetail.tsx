"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CircleCheck, Clock, ExternalLink, Headphones, MapPin, Music2, Pencil, RefreshCw, ShieldCheck, Sliders, Star, Timer, Wrench } from "lucide-react";
import ConsentEmbed from "@/components/consent/ConsentEmbed";
import PromoteButton from "@/components/promote/PromoteButton";
import OrderPanel from "@/components/services/OrderPanel";
import { CANCELLATION, CATEGORIES, type Addon, type Cancellation, type Package, type ServiceCategory } from "@/lib/services/catalog";
import { embedFor } from "@/lib/newsletters/format";

export type Listing = {
  id: string;
  seller_id: string;
  category: ServiceCategory;
  specialty: string;
  title: string;
  description: string;
  genres: string[];
  mode: "remote" | "onsite" | "both";
  city: string | null;
  travel_km: number | null;
  equipment: string | null;
  cover_url: string | null;
  portfolio: string[];
  faq: { q: string; a: string }[];
  packages: Package[];
  addons: Addon[];
  cancellation: Cancellation;
  status: string;
  rating_avg: number;
  rating_count: number;
  orders_completed: number;
  badges: string[];
};
type Data = {
  listing: Listing;
  seller: { id: string; name: string; username: string | null; avatar: string | null; city: string | null } | null;
  isOwner: boolean;
  signedIn: boolean;
  unavailable: string[];
  reviews: { id: string; rating: number; body: string | null; reply: string | null; createdAt: string; buyer: string }[];
  responseHours: number | null;
};

const ICON = { musician: Music2, engineer: Sliders, dj: Headphones };
const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 sm:p-6";

function Stars({ n, size = "w-4 h-4" }: { n: number; size?: string }) {
  return (
    <span className="inline-flex" aria-label={`${n.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`${size} ${i <= Math.round(n) ? "fill-amber-400 text-amber-400" : "text-gray-300 dark:text-zinc-600"}`} aria-hidden="true" />)}
    </span>
  );
}

export default function ServiceDetail({ id }: { id: string }) {
  const sp = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    fetch(`/api/services/${id}`, { cache: "no-store" }).then(async (r) => {
      if (!r.ok) return setMissing(true);
      setData(await r.json());
    });
    fetch(`/api/services/${id}/view`, { method: "POST" }).catch(() => undefined);
  }, [id]);

  if (missing) return <div className="min-h-[60vh] grid place-items-center text-gray-600 dark:text-gray-400">This service isn&apos;t available.</div>;
  if (!data) return <div className="min-h-screen bg-gray-50 dark:bg-zinc-950" aria-busy="true" />;
  const l = data.listing;
  const Icon = ICON[l.category];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 pb-16">
      <div className="max-w-6xl mx-auto px-4 pt-6">
        <Link href={`/services?category=${l.category}`} className="text-xs font-semibold text-gray-500 hover:text-emerald-600">← {CATEGORIES[l.category].plural}</Link>
        {sp.get("saved") && <p role="status" className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-900 dark:text-emerald-200 px-4 py-3 text-sm font-semibold"><CircleCheck className="w-5 h-5 text-emerald-600" aria-hidden="true" /> Saved. Your service is live.</p>}
        {data.isOwner && (
          <div className={`${card} mt-3 flex flex-wrap items-center gap-3`}>
            <p className="text-sm text-gray-700 dark:text-gray-300 flex-1">This is your listing{l.status === "paused" ? " (paused: buyers can't see it)" : ""}.</p>
            <Link href={`/services/${l.id}/edit`} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 hover:border-emerald-500"><Pencil className="w-4 h-4" aria-hidden="true" /> Edit</Link>
            {l.status === "active" && <PromoteButton kind="service" refId={l.id} label="Boost" />}
            <Link href="/services/dashboard" className="px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Seller dashboard</Link>
          </div>
        )}
      </div>

      <div className="max-w-6xl mx-auto px-4 mt-4 grid gap-6 lg:grid-cols-[1fr_380px] items-start">
        <div className="space-y-6 min-w-0">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" aria-hidden="true" /> {CATEGORIES[l.category].label} · {l.specialty}</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mt-1">{l.title}</h1>
            <div className="flex flex-wrap items-center gap-3 mt-3 text-sm">
              {data.seller && (
                <Link href={data.seller.username ? `/u/${data.seller.username}` : "#"} className="inline-flex items-center gap-2 font-semibold text-gray-900 dark:text-white hover:underline">
                  {data.seller.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={data.seller.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                  ) : (
                    <span className="w-8 h-8 rounded-full bg-emerald-700 text-white grid place-items-center text-xs font-bold">{data.seller.name[0]}</span>
                  )}
                  {data.seller.name}
                </Link>
              )}
              {l.rating_count > 0 ? <span className="inline-flex items-center gap-1.5"><Stars n={l.rating_avg} /> <strong>{l.rating_avg.toFixed(1)}</strong> <span className="text-gray-500">({l.rating_count} reviews)</span></span> : <span className="font-semibold text-emerald-700 dark:text-emerald-400">New on GRID</span>}
              {l.orders_completed > 0 && <span className="text-gray-500">{l.orders_completed} job{l.orders_completed === 1 ? "" : "s"} completed</span>}
              {data.responseHours != null && <span className="text-gray-500">Replies in about {data.responseHours < 1 ? "an hour" : `${Math.round(data.responseHours)} h`}</span>}
              {l.badges.map((b) => <span key={b} className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 font-bold text-xs">{b}</span>)}
            </div>
          </div>

          <div className="relative aspect-[16/9] rounded-2xl overflow-hidden bg-gradient-to-br from-emerald-600 via-emerald-800 to-zinc-950 grid place-items-center">
            {l.cover_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={l.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
            ) : (
              <Icon className="w-20 h-20 text-white/80" aria-hidden="true" />
            )}
          </div>

          <section className={card}>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">About this service</h2>
            <p className="mt-3 text-gray-700 dark:text-gray-300 whitespace-pre-line leading-7">{l.description}</p>
            <dl className="grid gap-3 sm:grid-cols-2 mt-5 text-sm">
              <div className="flex gap-2"><dt><MapPin className="w-4 h-4 text-emerald-600 mt-0.5" aria-label="Where" /></dt><dd className="text-gray-700 dark:text-gray-300">{l.mode === "remote" ? "Remote (online)" : `${l.mode === "both" ? "Remote or on-site" : "On-site"} · ${l.city ?? ""}${l.travel_km ? `, travels up to ${l.travel_km} km` : ""}`}</dd></div>
              {l.genres.length > 0 && <div className="flex gap-2"><dt><Music2 className="w-4 h-4 text-emerald-600 mt-0.5" aria-label="Genres" /></dt><dd className="text-gray-700 dark:text-gray-300">{l.genres.join(", ")}</dd></div>}
              {l.equipment && <div className="flex gap-2 sm:col-span-2"><dt><Wrench className="w-4 h-4 text-emerald-600 mt-0.5" aria-label="Equipment" /></dt><dd className="text-gray-700 dark:text-gray-300 whitespace-pre-line">{l.equipment}</dd></div>}
              {l.mode !== "remote" && <div className="flex gap-2 sm:col-span-2"><dt><ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5" aria-label="Cancellation" /></dt><dd className="text-gray-700 dark:text-gray-300"><strong>{CANCELLATION[l.cancellation].label} cancellation:</strong> {CANCELLATION[l.cancellation].text}</dd></div>}
            </dl>
          </section>

          {l.portfolio.length > 0 && (
            <section className={card}>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Portfolio</h2>
              <div className="mt-4 space-y-4">
                {l.portfolio.map((u) => {
                  const e = embedFor(u);
                  return e ? (
                    <ConsentEmbed key={u} src={e.src} title={e.title} height={e.height} className="w-full rounded-xl border-0" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />
                  ) : (
                    <a key={u} href={u} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline break-all"><ExternalLink className="w-4 h-4 flex-none" aria-hidden="true" /> {u}</a>
                  );
                })}
              </div>
            </section>
          )}

          {l.faq.length > 0 && (
            <section className={card}>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">FAQ</h2>
              <div className="mt-3 divide-y divide-gray-100 dark:divide-zinc-800">
                {l.faq.map((f) => (
                  <details key={f.q} className="py-3 group">
                    <summary className="font-semibold text-gray-900 dark:text-white cursor-pointer">{f.q}</summary>
                    <p className="mt-2 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          <section className={card} id="reviews">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Reviews {data.reviews.length > 0 && <span className="text-gray-500 font-normal">({l.rating_count})</span>}</h2>
            {data.reviews.length === 0 ? (
              <p className="text-sm text-gray-500 mt-2">No reviews yet. Only buyers who complete an order can review, so every review is real.</p>
            ) : (
              <ul className="mt-3 divide-y divide-gray-100 dark:divide-zinc-800">
                {data.reviews.map((r) => (
                  <li key={r.id} className="py-4">
                    <div className="flex items-center gap-2 text-sm"><Stars n={r.rating} /><span className="font-semibold text-gray-900 dark:text-white">{r.buyer}</span><span className="text-gray-500">· {new Date(r.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</span></div>
                    {r.body && <p className="mt-2 text-gray-700 dark:text-gray-300 whitespace-pre-line">{r.body}</p>}
                    {r.reply && <p className="mt-2 ml-4 pl-3 border-l-2 border-emerald-500 text-sm text-gray-600 dark:text-gray-400"><strong>Seller:</strong> {r.reply}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="lg:sticky lg:top-20 space-y-4">
          <OrderPanel listing={l} sellerName={data.seller?.name ?? "the seller"} isOwner={data.isOwner} signedIn={data.signedIn} unavailable={data.unavailable} />
          <div className={`${card} text-sm space-y-2`}>
            {[
              [ShieldCheck, "Your payment is held by GRID until you approve the work"],
              [RefreshCw, "Problem? Report it and we freeze the payment while we help"],
              [Clock, "Pay securely by card with Stripe"],
              [Timer, "Sellers keep their reviews, so they care about your result"],
            ].map(([I, t]) => {
              const C = I as typeof Clock;
              return <p key={t as string} className="flex gap-2 text-gray-700 dark:text-gray-300"><C className="w-4 h-4 text-emerald-600 flex-none mt-0.5" aria-hidden="true" /> {t as string}</p>;
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
