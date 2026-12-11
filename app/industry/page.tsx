import Link from "next/link";
import type { Metadata } from "next";
import { BadgeCheck, BookOpen, Briefcase, Building2, ChevronDown, Disc3, FileText, Headphones, Lock, Megaphone, Mic2, Music, Search, Sliders, Sparkles, Star, Ticket, Users, type LucideIcon } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { FEATURES } from "@/lib/entitlements/catalog";
import { AUTO_RELEASE_DAYS, BALANCE_DUE_DAYS, BUYER_FEE_RATE, CATEGORIES, DEPOSIT_RATE, type ServiceCategory } from "@/lib/services/catalog";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "GRID Industry: hire anyone in music | GRID",
  description: "Book DJs, bands, engineers and session players on GRID. Pay safely: GRID holds the money until the job is done. Plus straight answers on fees, splits and bookings.",
};

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const pct = (r: number) => `${Math.round(r * 100)}%`;
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { maximumFractionDigits: p % 100 ? 2 : 0, minimumFractionDigits: p % 100 ? 2 : 0 })}`;

const WHO: { Icon: LucideIcon; label: string; hint: string; href: string }[] = [
  { Icon: Disc3, label: "DJs", hint: "Club, wedding, festival", href: "/djs" },
  { Icon: Music, label: "Bands", hint: "Live acts for any night", href: "/bands" },
  { Icon: Mic2, label: "Vocalists", hint: "Toplines, features, live", href: "/vocalists" },
  { Icon: Headphones, label: "Producers", hint: "Beats and production", href: "/producers" },
  { Icon: Sliders, label: "Engineers", hint: "Mix, master, live sound", href: "/services?category=engineer" },
  { Icon: Users, label: "Session musicians", hint: "Any instrument", href: "/services?category=musician" },
  { Icon: Building2, label: "Venues", hint: "Rooms and clubs", href: "/venues" },
  { Icon: Megaphone, label: "Promoters", hint: "Nights and tours", href: "/promoters" },
  { Icon: Briefcase, label: "Gigs & jobs", hint: "Paid work, posted by the industry", href: "/opportunities" },
];

type Listing = { id: string; title: string; category: ServiceCategory; city: string | null; packages: { price_pence?: number }[]; rating_avg: number | string | null; rating_count: number | null; orders_completed: number | null; views: number | null; seller_id: string };

async function data() {
  try {
    const admin = createAdminClient();
    const { data: rows, count } = await admin.from("service_listings").select("id, title, category, city, packages, rating_avg, rating_count, orders_completed, views, seller_id", { count: "exact" })
      .eq("status", "active").order("orders_completed", { ascending: false }).limit(60);
    const list = (rows ?? []) as Listing[];
    const top = [...list].sort((a, b) => (Number(b.orders_completed) || 0) - (Number(a.orders_completed) || 0) || (Number(b.rating_count) || 0) - (Number(a.rating_count) || 0) || (Number(b.views) || 0) - (Number(a.views) || 0)).slice(0, 3);
    const ids = top.map((l) => l.seller_id);
    const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] };
    const name = new Map((people ?? []).map((p) => [p.id as string, (p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) as string]));
    const cities = new Set(list.map((l) => (l.city ?? "").split(",")[0].trim().toLowerCase()).filter(Boolean)).size;
    return {
      total: count ?? list.length, cities,
      popular: top.map((l) => {
        const prices = (l.packages ?? []).map((p) => Number(p.price_pence)).filter((n) => n > 0);
        return { id: l.id, title: l.title, label: CATEGORIES[l.category]?.label ?? "Service", who: [name.get(l.seller_id), l.city].filter(Boolean).join(" · "), from: prices.length ? Math.min(...prices) : null, rating: Number(l.rating_count) > 0 ? Number(l.rating_avg) : null, reviews: Number(l.rating_count) || 0 };
      }),
    };
  } catch {
    return { total: 0, cities: 0, popular: [] };
  }
}

// Short, accurate guides. Numbers come from GRID's own settings so they never go out of date.
function guides() {
  const seller = FEATURES.seller_fee_rate.values, gear = FEATURES.gear_fee_rate.values;
  return [
    { id: "fees", title: "What GRID charges", short: `Buyers pay a ${pct(BUYER_FEE_RATE)} booking fee on services. Sellers pay ${pct(seller.free)} (${pct(seller.premium)} on Premium).`,
      body: [`Services and bookings: the buyer pays a ${pct(BUYER_FEE_RATE)} booking fee on top of the price, shown before paying. The seller pays a GRID fee of ${pct(seller.free)}, or ${pct(seller.premium)} with Premium.`, `Marketplace and licensing sales: ${pct(seller.free)} GRID selling fee (${pct(seller.premium)} with Premium). Gear sales: ${pct(gear.free)} (${pct(gear.premium)} with Premium).`, "Tickets: £0 GRID commission. You only pay the card processing fee that any payment provider charges."],
      link: { label: "Compare plans", href: "/settings/subscriptions" } },
    { id: "held", title: "How held payments work", short: `The buyer pays GRID up front; the seller is paid ${AUTO_RELEASE_DAYS} days after the job, unless there's a problem.`,
      body: ["When you book through GRID, the money goes to GRID first, so the seller knows it's there and the buyer knows it's safe.", `For gigs more than ${BALANCE_DUE_DAYS} days away, a ${pct(DEPOSIT_RATE)} deposit confirms the date and the rest is due ${BALANCE_DUE_DAYS} days before.`, `GRID pays the seller ${AUTO_RELEASE_DAYS} days after the work is delivered or the gig happens, unless the buyer reports a problem. Refunds follow the seller's cancellation policy, shown before you pay.`],
      link: { label: "Your orders and bookings", href: "/orders" } },
    { id: "splits", title: "Splitting a song fairly", short: "Agree the splits in a Writers Room, everyone signs, download the split sheet.",
      body: ["Start a song in the Writers Room and invite your co-writers with the share you're proposing.", "Everyone can accept or suggest a different split. When all writers sign, the split sheet is locked and you can download it as a PDF.", "Changes later need everyone to sign again, and the full history is kept."],
      link: { label: "Open the Writers Room", href: "/writers" } },
    { id: "booking", title: "Booking an artist", short: "Send an offer, agree the fee, pay a deposit to lock the date.",
      body: ["Find artists by describing the gig in plain words, or browse by genre and city.", "Send an offer with the date, set times, venue and fee. The artist can accept, suggest another fee or decline, and you see what you'll pay before sending.", "Once they accept, pay the deposit within 24 hours to lock in the date. GRID holds the money until after the gig."],
      link: { label: "Find talent with AI", href: "/business#ai" } },
    { id: "promote", title: "Promoting a release", short: "Make a share-ready clip, boost the post, and see who saw it.",
      body: ["Create content turns your track into a clip and captions sized for each app, ready for you to post yourself.", "Boost a post, listing or profile to show it to more people on GRID, and check the results in the Boost hub.", "If you remove a boosted item early, unused whole days are refunded."],
      link: { label: "Create content", href: "/create" } },
    { id: "tickets", title: "Selling tickets", short: "Create an event and sell tickets with £0 GRID commission.",
      body: ["Create an event page, set your ticket types and start selling.", "GRID takes £0 commission on tickets; you only pay card processing.", "Promote the night with a boost or an ad on GRID."],
      link: { label: "Sell tickets with GRID", href: "/for-promoters" } },
  ];
}

export default async function IndustryPage() {
  const d = await data();
  const learn = guides();
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1100px] px-4 py-6 space-y-6">
        <section className={`${card} p-6 sm:p-10 text-center`} aria-labelledby="ind-h">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-3 py-1 rounded-full"><BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />GRID Industry</span>
          <h1 id="ind-h" className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mt-3">Hire anyone in music. Pay safely.</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">DJs, bands, engineers, session players and crews. GRID holds the money until the job is done.</p>
          <form action="/services" method="get" role="search" className="mt-5 max-w-xl mx-auto flex gap-2">
            <label className="flex-1 flex items-center gap-2 border border-gray-300 dark:border-zinc-700 rounded-full px-4 bg-gray-50 dark:bg-zinc-800 focus-within:border-emerald-500">
              <Search className="w-4 h-4 text-gray-400 shrink-0" aria-hidden="true" />
              <span className="sr-only">Search services</span>
              <input name="q" placeholder="DJ, mixing engineer, wedding band…" className="flex-1 min-w-0 bg-transparent py-2.5 text-sm focus:outline-none" />
            </label>
            <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-5 rounded-full">Search</button>
          </form>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Link href="/business#ai" className="text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-4 py-2 rounded-full inline-flex items-center gap-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"><Sparkles className="w-4 h-4" aria-hidden="true" />Describe it, AI finds them</Link>
            <Link href="/jobs?post=1" className="text-sm font-bold border border-gray-300 dark:border-zinc-700 px-4 py-2 rounded-full hover:bg-gray-50 dark:hover:bg-zinc-800">Post a gig for free</Link>
          </div>
          {d.total >= 10 && <p className="text-xs text-gray-500 mt-4"><b>{d.total.toLocaleString("en-GB")}</b> services listed{d.cities > 1 ? <> in <b>{d.cities}</b> cities</> : null}</p>}
        </section>

        {d.popular.length > 0 && (
          <section aria-labelledby="pop-h">
            <div className="flex items-end justify-between"><h2 id="pop-h" className="font-bold text-lg text-gray-900 dark:text-white">Popular services</h2><Link href="/services" className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See all →</Link></div>
            <div className="grid sm:grid-cols-3 gap-4 mt-2">{d.popular.map((s) => (
              <Link key={s.id} href={`/services/${s.id}`} className={`${card} p-4 hover:border-emerald-500`}>
                <span className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">{s.label}</span>
                <span className="block font-bold mt-1 text-gray-900 dark:text-white">{s.title}</span>
                {s.who && <span className="block text-xs text-gray-500">{s.who}</span>}
                <span className="flex justify-between items-center mt-3">
                  <span className="text-sm font-bold">{s.from !== null ? `From ${gbp(s.from)}` : "Ask for a price"}</span>
                  <span className="text-xs text-gray-600 dark:text-gray-400 inline-flex items-center gap-0.5"><Star className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />{s.rating !== null ? `${s.rating.toFixed(1)} (${s.reviews})` : "New"}</span>
                </span>
              </Link>
            ))}</div>
          </section>
        )}

        <section aria-labelledby="who-h">
          <h2 id="who-h" className="font-bold text-lg text-gray-900 dark:text-white">Browse by who you need</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-2">{WHO.map(({ Icon, label, hint, href }) => (
            <Link key={label} href={href} className={`${card} p-3 flex items-center gap-3 hover:border-emerald-500`}>
              <span className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 grid place-items-center shrink-0" aria-hidden="true"><Icon className="w-5 h-5 text-emerald-600" /></span>
              <span><span className="block text-sm font-bold text-gray-900 dark:text-white">{label}</span><span className="block text-xs text-gray-500">{hint}</span></span>
            </Link>
          ))}</div>
        </section>

        <section aria-label="Why GRID" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {([[Lock, "Held payment", "The seller is paid after the job's done", "/orders"], [Star, "Real reviews", "Only from paid GRID bookings", "/services"], [FileText, "Riders built in", "Tech and hospitality, one link", "/rider"], [Ticket, "£0 ticket commission", "Run the whole night on GRID", "/for-promoters"]] as [LucideIcon, string, string, string][]).map(([Icon, t, h, href]) => (
            <Link key={t} href={href} className={`${card} p-4 hover:border-emerald-500`}><Icon className="w-5 h-5 text-emerald-600" aria-hidden="true" /><span className="block font-bold text-sm mt-2 text-gray-900 dark:text-white">{t}</span><span className="block text-xs text-gray-500">{h}</span></Link>
          ))}
        </section>

        <section id="learn" className={`${card} p-5 scroll-mt-20`} aria-labelledby="learn-h">
          <div className="flex items-center gap-2"><BookOpen className="w-5 h-5 text-emerald-600" aria-hidden="true" /><h2 id="learn-h" className="font-bold text-lg text-gray-900 dark:text-white">Learn with GRID</h2></div>
          <p className="text-sm text-gray-500">Short, straight answers on money and deals in music.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3 items-start">{learn.map((g) => (
            <details key={g.id} id={`learn-${g.id}`} className="group rounded-lg border border-gray-200 dark:border-zinc-700 p-3 open:border-emerald-500">
              <summary className="cursor-pointer list-none">
                <span className="flex items-start justify-between gap-2"><span className="text-sm font-bold text-gray-900 dark:text-white">{g.title}</span><ChevronDown className="w-4 h-4 text-gray-400 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" /></span>
                <span className="block text-xs text-gray-600 dark:text-gray-400 mt-1">{g.short}</span>
                <span className="block text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-2 group-open:hidden">Read more →</span>
              </summary>
              <div className="mt-2 space-y-1.5 text-xs text-gray-700 dark:text-gray-300">{g.body.map((p) => <p key={p}>{p}</p>)}</div>
              <Link href={g.link.href} className="mt-2 inline-block text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">{g.link.label} →</Link>
            </details>
          ))}</div>
        </section>

        <div className="grid sm:grid-cols-2 gap-4">
          {[{ k: "Hiring", t: "Post a brief, get offers, pay safely", steps: ["Describe what you need", "Compare real profiles and prices", "Pay a deposit; GRID holds it"], cta: ["Post a gig for free", "/jobs?post=1"], solid: true },
            { k: "Getting hired", t: "List a service, get booked, get paid", steps: ["Create a service with your prices", "Show up in search and AI matches", `Paid ${AUTO_RELEASE_DAYS} days after the gig`], cta: ["Create a service", "/services/new"], solid: false }].map((b) => (
            <section key={b.k} className={`${card} p-5`} aria-label={b.k}>
              <p className="text-xs font-bold uppercase text-gray-500">{b.k}</p>
              <p className="font-bold mt-1 text-gray-900 dark:text-white">{b.t}</p>
              <ol className="mt-1">{b.steps.map((s, i) => <li key={s} className="text-sm mt-2 flex gap-2 text-gray-800 dark:text-gray-200"><span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-xs grid place-items-center shrink-0" aria-hidden="true">{i + 1}</span>{s}</li>)}</ol>
              <Link href={b.cta[1]} className={`mt-3 inline-block text-xs font-bold px-3 py-1.5 rounded-full ${b.solid ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50"}`}>{b.cta[0]}</Link>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
