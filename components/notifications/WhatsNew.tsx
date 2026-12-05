import Link from "next/link";
import { CalendarCheck, ChevronRight, Newspaper, Radio, Rocket } from "lucide-react";

export const GRID_NEWS = [
  { href: "/sessions/new", Icon: Radio, title: "Paid GRID Sessions", sub: "Sell tickets to your live masterclass or A&R session" },
  { href: "/boost", Icon: Rocket, title: "Boost a track", sub: "Get into Trending on GRID Mix" },
  { href: "/messages", Icon: CalendarCheck, title: "Booking offers in chat", sub: "Send an offer and get paid safely for gigs" },
];

/** "What's new on GRID": product news with a link to try each one. */
export default function WhatsNew() {
  return (
    <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" data-testid="whats-new">
      <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500 flex items-center gap-1"><Newspaper className="w-3.5 h-3.5" aria-hidden="true" />What&apos;s new on GRID</h2>
      <ul className="mt-1">
        {GRID_NEWS.map(({ href, Icon, title, sub }) => (
          <li key={href}>
            <Link href={href} className="group mt-1 flex items-start gap-2 rounded-lg p-1.5 hover:bg-emerald-50 dark:hover:bg-zinc-800">
              <Icon className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span className="flex-1 min-w-0 text-sm"><b className="block text-gray-900 dark:text-white group-hover:text-emerald-700">{title}</b><span className="text-xs text-gray-500">{sub}</span></span>
              <ChevronRight className="w-4 h-4 mt-0.5 shrink-0 text-gray-300" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
