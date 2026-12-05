import Link from "next/link";
import { ChevronRight, Coins, Crown, Disc3, Headphones, Link2, Mic2, Radio, Rocket, ShoppingBag } from "lucide-react";

const PRODUCTS = [
  { href: "/services", Icon: Headphones, title: "Services", sub: "Book studios, mixing, DJs" },
  { href: "/sessions", Icon: Radio, title: "GRID Sessions", sub: "Live masterclasses & A&R" },
  { href: "/marketplace", Icon: ShoppingBag, title: "Marketplace", sub: "Gear, beats & sample packs" },
  { href: "/submit", Icon: Mic2, title: "Pitch your track", sub: "Reach curators & labels" },
  { href: "/distribution", Icon: Disc3, title: "Distribution", sub: "Release to Spotify & more" },
  { href: "/boost", Icon: Rocket, title: "Boost", sub: "Get seen by promoters" },
  { href: "/link", Icon: Link2, title: "GRID Link", sub: "One link for your bio" },
  { href: "/royalties", Icon: Coins, title: "Royalties", sub: "Track what you're owed" },
];

/** "Grow on GRID": links to GRID's paid products, beside the playlist (under it on phones). */
export default function GrowRail({ className = "" }: { className?: string }) {
  return (
    <aside className={`text-left ${className}`} data-testid="grow-rail" aria-label="Grow on GRID">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Grow on GRID</p>
      <ul className="mt-2 grid gap-0.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-1">
        {PRODUCTS.map(({ href, Icon, title, sub }) => (
          <li key={href}>
            <Link href={href} className="group flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-emerald-50 dark:hover:bg-zinc-800">
              <span className="w-8 h-8 shrink-0 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 grid place-items-center"><Icon className="w-4 h-4 text-emerald-600" aria-hidden="true" /></span>
              <span className="flex-1 min-w-0">
                <b className="block text-sm text-gray-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400">{title}</b>
                <span className="block text-[11px] text-gray-500 truncate">{sub}</span>
              </span>
              <ChevronRight className="w-4 h-4 shrink-0 text-gray-300" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/pro" data-cta="messages-rail-pro" className="mt-4 block rounded-xl bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/20 dark:to-amber-900/10 border border-amber-200 dark:border-amber-900 p-3 hover:border-amber-300">
        <span className="text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1"><Crown className="w-4 h-4" aria-hidden="true" />Go Pro</span>
        <span className="block text-xs text-amber-900/80 dark:text-amber-200/80 mt-1">More new chats every week, the Pro badge and full analytics. Cancel anytime.</span>
        <span className="mt-2 block text-center rounded-full bg-emerald-600 text-white text-xs font-bold py-1.5">See plans</span>
      </Link>
    </aside>
  );
}
