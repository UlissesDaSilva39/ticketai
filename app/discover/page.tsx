import Link from "next/link";
import { ArrowRight, Building2, CalendarDays, Disc3, Headphones, Megaphone, Mic2, Radio, ShoppingBag, Tent, Users } from "lucide-react";
import { Sidebar } from "@/components/sidebar/Sidebar";

export const metadata = { title: "Discover | GRID", description: "Discover events, artists, venues, promoters, festivals and labels on GRID." };

const SECTIONS = [
  { href: "/discover/events", label: "Events", d: "What's on near you, by city, genre and date.", Icon: CalendarDays },
  { href: "/discover/artists", label: "Artists", d: "Find artists to book, follow and work with.", Icon: Mic2 },
  { href: "/discover/venues", label: "Venues", d: "Clubs, bars and halls with their capacity and contacts.", Icon: Building2 },
  { href: "/discover/promoters", label: "Promoters", d: "The people behind the nights you love.", Icon: Megaphone },
  { href: "/discover/festivals", label: "Festivals", d: "Line-ups and dates for the season ahead.", Icon: Tent },
  { href: "/discover/labels", label: "Labels", d: "Record labels and who they release.", Icon: Disc3 },
];

const MORE = [
  { href: "/live", label: "GRID LIVE", d: "Watch sets and sessions live now", Icon: Radio },
  { href: "/services", label: "Services", d: "Hire musicians, engineers and DJs", Icon: Headphones },
  { href: "/groups", label: "Groups", d: "Join communities in your scene", Icon: Users },
  { href: "/marketplace", label: "Marketplace", d: "Beats, samples, merch and more", Icon: ShoppingBag },
];

export default function Discover() {
  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block">
          <Sidebar />
        </aside>
        <main className="col-span-12 lg:col-span-9 space-y-6 min-w-0">
          <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Discover</p>
            <h1 className="text-3xl sm:text-4xl font-bold mt-2">Explore the music scene</h1>
            <p className="text-emerald-50/90 mt-2 max-w-2xl">Events, artists, venues, promoters, festivals and labels, all in one place.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/discover/events" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50">Find events <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
              <Link href="/discover/artists" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold border border-white/60 hover:bg-white/10">Browse artists</Link>
            </div>
          </section>

          <section aria-labelledby="browse-h">
            <h2 id="browse-h" className="text-lg font-bold text-gray-900 dark:text-white mb-3">Browse</h2>
            <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {SECTIONS.map(({ href, label, d, Icon }) => (
                <li key={href}>
                  <Link href={href} className="group h-full flex flex-col bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 shadow-sm hover:shadow-md hover:border-emerald-400 transition">
                    <span className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Icon className="w-6 h-6" /></span>
                    <span className="mt-3 font-bold text-gray-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400">{label}</span>
                    <span className="text-sm text-gray-600 dark:text-gray-400 mt-1 flex-1">{d}</span>
                    <span className="mt-3 text-sm font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">Explore <ArrowRight className="w-4 h-4" aria-hidden="true" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="more-h">
            <h2 id="more-h" className="text-lg font-bold text-gray-900 dark:text-white mb-3">More on GRID</h2>
            <ul className="grid sm:grid-cols-2 gap-3">
              {MORE.map(({ href, label, d, Icon }) => (
                <li key={href}>
                  <Link href={href} className="flex items-center gap-3 bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-4 hover:border-emerald-400 transition-colors">
                    <Icon className="w-6 h-6 text-emerald-600 flex-none" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-gray-900 dark:text-white">{label}</span>
                      <span className="block text-sm text-gray-500 truncate">{d}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}
