import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, ShieldCheck, Store, Truck, MapPin } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { offerStatus, type OfferRow } from "@/lib/gear/offers";
import { categoryLabel, conditionLabel, CONDITIONS, departmentById } from "@/lib/gear/catalog";
import { loadGear, sellerName } from "@/lib/gear/server";
import GearGallery from "./GearGallery";
import GearBuyBox from "./GearBuyBox";
import RememberView from "./RememberView";
import ReportButton from "@/components/privacy/ReportButton";
import { ratingsFor } from "@/lib/reviews/server";
import Stars from "@/components/reviews/Stars";

// A gear listing. Shareable: visitors can see it; buying needs an account.
export const dynamic = "force-dynamic";

const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const d = await loadGear((await params).id).catch(() => null);
  if (!d) return { title: "Gear | GRID Marketplace" };
  const desc = `${conditionLabel(d.gear.condition)} · ${gbp(d.gear.price_pence)}${d.gear.location ? ` · ${d.gear.location}` : ""}. ${d.gear.description ?? ""}`.slice(0, 160);
  return { title: `${d.gear.title} | GRID Marketplace`, description: desc, openGraph: { title: d.gear.title, description: desc, images: d.photos[0] ? [d.photos[0]] : undefined } };
}

export default async function GearPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await loadGear(id);
  if (!d) notFound();
  const { gear: g, photos, seller, sellerSales } = d;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  const mine = user?.id === g.seller_id;
  // Has this member saved it, or got an open offer on it?
  let saved = false;
  let myOffer: { id: string; status: string; amount: number; counter: number | null; agreed: number | null; expires: string } | null = null;
  if (user && !mine) {
    const admin = createAdminClient();
    const [{ data: s }, { data: offers }] = await Promise.all([
      admin.from("marketplace_saves").select("listing_id").eq("user_id", user.id).eq("listing_id", g.id).maybeSingle(),
      admin.from("marketplace_offers").select("id, status, amount_pence, counter_pence, agreed_pence, expires_at").eq("listing_id", g.id).eq("buyer_id", user.id).in("status", ["pending", "countered", "accepted"]).order("created_at", { ascending: false }).limit(1),
    ]);
    saved = !!s;
    const o = offers?.[0] as (OfferRow & { id: string }) | undefined;
    if (o && offerStatus(o) !== "expired") myOffer = { id: o.id, status: o.status, amount: o.amount_pence, counter: o.counter_pence, agreed: o.agreed_pence, expires: o.expires_at };
  }
  const dept = departmentById(g.department);
  const cond = CONDITIONS.find((c) => c.id === g.condition);
  const soldOut = g.quantity < 1 || g.status !== "active";
  const name = sellerName(seller);
  const sellerRating = (await ratingsFor([g.seller_id]).catch(() => new Map())).get(g.seller_id)?.seller;
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";
  const specs = [
    ["Brand", g.brand], ["Model", g.model], ["Year", g.year ? String(g.year) : null], ["Condition", cond ? `${cond.label}: ${cond.detail}` : null], ["What's included", g.includes],
    ["Type", categoryLabel(g.department, g.category)], ["Available", g.quantity > 1 ? `${g.quantity} in stock` : null],
  ].filter((x) => x[1]) as [string, string][];

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
        {!soldOut && <RememberView id={g.id} title={g.title} pricePence={g.price_pence} photo={photos[0] ?? null} dept={g.department} />}
        <nav className="text-xs text-gray-500" aria-label="Breadcrumb"><Link href="/marketplace" className="hover:text-emerald-700">Marketplace</Link> › <span>Gear</span> › <span>{dept?.label}</span> › <span>{categoryLabel(g.department, g.category)}</span></nav>
        <div className="mt-3 grid grid-cols-12 gap-6">
          <div className={`${card} p-3 col-span-12 md:col-span-7 md:row-start-1`}><GearGallery photos={photos} title={g.title} dept={g.department} /></div>
          {/* On phones the price and Buy now come straight after the photos. */}
          <section className="col-span-12 md:col-span-7 space-y-4 order-last md:order-none">
            {specs.length > 0 && (
              <div className={`${card} p-5`}>
                <h2 className="font-bold text-gray-900 dark:text-white">Details</h2>
                <dl className="mt-2 divide-y divide-gray-100 dark:divide-zinc-800 text-sm">
                  {specs.map(([k, v]) => <div key={k} className="py-2 grid grid-cols-3 gap-3"><dt className="text-gray-500">{k}</dt><dd className="col-span-2 font-medium text-gray-900 dark:text-white">{v}</dd></div>)}
                </dl>
              </div>
            )}
            {g.description && <div className={`${card} p-5`}><h2 className="font-bold text-gray-900 dark:text-white">Description</h2><p className="mt-2 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">{g.description}</p></div>}
          </section>

          <aside className="col-span-12 md:col-span-5 md:col-start-8 md:row-start-1 md:row-span-2 space-y-4">
            <div className={`${card} p-5`}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">{dept?.label}</p>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{g.title}</h1>
              <span className={`mt-2 inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${g.condition === "brand_new" ? "bg-emerald-600 text-white" : "bg-gray-100 dark:bg-zinc-800 text-gray-800 dark:text-gray-200"}`}>{conditionLabel(g.condition)}</span>
              <p className="mt-3 text-3xl font-bold text-gray-900 dark:text-white">{gbp(g.price_pence)} {g.original_price_pence && g.original_price_pence > g.price_pence && <span className="text-base font-normal line-through text-gray-400">{gbp(g.original_price_pence)}</span>}</p>
              <ul className="mt-2 space-y-1 text-sm text-gray-700 dark:text-gray-300">
                {g.shipping_pence !== null && <li className="flex items-center gap-2"><Truck className="w-4 h-4 text-emerald-600" aria-hidden="true" />{g.shipping_pence === 0 ? "Free tracked delivery (UK)" : `${gbp(g.shipping_pence)} tracked delivery (UK)`}</li>}
                {g.collection && <li className="flex items-center gap-2"><MapPin className="w-4 h-4 text-emerald-600" aria-hidden="true" />Free collection{g.location || g.postcode_area ? ` in ${[g.location, g.postcode_area].filter(Boolean).join(", ")}` : ""}</li>}
              </ul>
              <div className="mt-4">
                <GearBuyBox id={g.id} sellerId={g.seller_id} title={g.title} mine={mine} signedIn={!!user} soldOut={soldOut} delivery={g.shipping_pence !== null} collection={g.collection} pricePence={g.price_pence} shippingPence={g.shipping_pence ?? 0} quantity={g.quantity} status={g.status} acceptsOffers={g.accepts_offers} saved={saved} myOffer={myOffer} />
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900 p-4 text-sm text-gray-800 dark:text-gray-200">
              <p className="font-bold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" /> GRID Buyer Protection</p>
              <p className="mt-1">Your payment is held by GRID and only released to the seller when you confirm the gear arrived as described, or {g.shipping_pence !== null ? "10 days after it was sent" : "3 days after collection"} if you don&apos;t report a problem. If it&apos;s not sent within 7 days you can cancel for a full refund.</p>
              <p className="mt-2 text-xs text-gray-600 dark:text-gray-400">Always pay through GRID. Never pay by bank transfer or outside GRID.</p>
            </div>
            <div className={`${card} p-4 flex items-start gap-3`}>
              {seller?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={seller.avatar_url} alt="" className="w-11 h-11 rounded-full object-cover" />
              ) : (
                <span className="w-11 h-11 rounded-full bg-emerald-700 text-white grid place-items-center font-bold" aria-hidden="true">{name.slice(0, 2).toUpperCase()}</span>
              )}
              <div className="text-sm min-w-0">
                <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1">{seller?.username ? <Link href={`/u/${seller.username}`} className="hover:text-emerald-700">{name}</Link> : name}{sellerSales > 0 && <BadgeCheck className="w-4 h-4 text-emerald-600" aria-label="Has sold on GRID" />}</p>
                <p className="text-gray-500">{[seller?.role, seller?.city].filter(Boolean).join(" · ")}</p>
                <p className="text-gray-600 dark:text-gray-400">{sellerSales > 0 ? `${sellerSales} ${sellerSales === 1 ? "sale" : "sales"} on GRID` : "New seller on GRID"}</p>
                {sellerRating?.count ? <p className="mt-0.5 flex items-center gap-1 text-gray-800 dark:text-gray-200" data-testid="gear-seller-rating"><Stars n={sellerRating.avg} size="w-3.5 h-3.5" /><b>{sellerRating.avg.toFixed(1)}</b><span className="text-gray-500">({sellerRating.count} verified review{sellerRating.count === 1 ? "" : "s"})</span>{seller?.username && <Link href={`/u/${seller.username}#reviews`} className="ml-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">Read reviews</Link>}</p> : null}
                {g.seller_type === "business" ? (
                  <p className="mt-1 font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-1"><Store className="w-4 h-4" aria-hidden="true" /> Shop · {g.returns_days ?? 14}-day returns</p>
                ) : (
                  <p className="mt-1 text-xs text-gray-500">Private seller: the gear must be as described.{g.returns_days ? ` Accepts returns within ${g.returns_days} days.` : ""}</p>
                )}
              </div>
            </div>
            {!mine && <div className="text-right"><ReportButton targetType="gear" targetId={g.id} what="this listing" className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-red-600" /></div>}
          </aside>
        </div>
      </div>
    </div>
  );
}
