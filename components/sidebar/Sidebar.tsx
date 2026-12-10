"use client";

import Link from "next/link";
import { Bookmark, CalendarDays, Crown, Headphones, Rocket, ShoppingBag, Sparkles, Users, Wallet, Link2, BarChart3, Coins, Mic2, LayoutGrid, PenLine, Disc3, Piano, Clapperboard } from "lucide-react";
import { LiveSidebarLink } from "@/components/home/LiveNow";
import FollowFaces from "@/components/sidebar/FollowFaces";
import { useMe, displayName, initials, roleLabel, compactNumber } from "@/lib/hooks/useMe";

// Same shortcuts, in the same order, as the Home page sidebar.
const LINKS = [
  { href: "/services", label: "Services", Icon: Headphones },
  { href: "/earnings", label: "Earnings", Icon: Wallet },
  { href: "/link", label: "GRID Link", Icon: Link2 },
  { href: "/insights", label: "Insights", Icon: BarChart3 },
  { href: "/royalties", label: "Royalties", Icon: Coins },
  { href: "/boost", label: "Boost", Icon: Rocket },
  { href: "/reels", label: "Reels", Icon: Clapperboard },
  { href: "/marketplace", label: "Marketplace", Icon: ShoppingBag },
  { href: "/submit", label: "Pitch your track", Icon: Mic2 },
  { href: "/writers", label: "Writers Room", Icon: PenLine },
  { href: "/compose", label: "Compose Room", Icon: Piano },
  { href: "/remix", label: "Remix", Icon: Disc3 },
  { href: "/saved", label: "Saved Items", Icon: Bookmark },
  { href: "/groups", label: "Groups", Icon: Users },
  { href: "/events", label: "Events", Icon: CalendarDays },
];
const NAV_LINK = "flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-emerald-50/70 dark:hover:bg-zinc-800 transition-colors group";

const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";

/** Left-hand card used on several pages: the signed-in member's real profile, plan and shortcuts. */
export function Sidebar() {
  const { me, loading } = useMe();
  const p = me?.profile;
  const tier = me?.pro?.tier ?? "free";

  return (
    <div className="space-y-3">
      {loading ? (
        <div className={`${card} h-56 animate-pulse`} aria-busy="true" />
      ) : me && p ? (
        <div className={`${card} overflow-hidden`}>
          <div className="h-16 bg-gradient-to-r from-emerald-600 to-emerald-500" />
          <div className="px-4 pb-4 text-center">
            <Link href={p.username ? `/u/${p.username}` : "/profile"} className="block -mt-9 mb-2 mx-auto w-[72px] h-[72px] rounded-full ring-4 ring-white dark:ring-zinc-900 overflow-hidden bg-emerald-800 text-white grid place-items-center text-2xl font-bold">
              {p.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
              ) : (
                <span aria-hidden="true">{initials(displayName(p))}</span>
              )}
            </Link>
            <p className="font-bold text-gray-900 dark:text-white">{displayName(p)}</p>
            <p className="text-sm text-gray-600 dark:text-gray-400">{roleLabel(p.role, p.genre)}</p>
            {p.city && <p className="text-xs text-gray-500 mt-0.5">{p.city}</p>}
          </div>
          <div className="grid grid-cols-2 border-t border-gray-100 dark:border-zinc-800 text-center text-sm">
            <Link href="/following" className="py-3 hover:bg-emerald-50/70 dark:hover:bg-zinc-800">
              <span className="block font-bold text-gray-900 dark:text-white">{compactNumber(me.counts.following)}</span>
              <span className="text-[11px] text-gray-500 uppercase tracking-wide">Following</span>
              <FollowFaces kind="following" />
            </Link>
            <Link href="/connections" className="py-3 hover:bg-emerald-50/70 dark:hover:bg-zinc-800 border-l border-gray-100 dark:border-zinc-800">
              <span className="block font-bold text-gray-900 dark:text-white">{compactNumber(me.counts.followers)}</span>
              <span className="text-[11px] text-gray-500 uppercase tracking-wide">Followers</span>
              <FollowFaces kind="followers" />
            </Link>
          </div>
        </div>
      ) : (
        <div className={`${card} p-5 text-center`}>
          <p className="font-bold text-gray-900 dark:text-white">Join the music industry network</p>
          <p className="text-sm text-gray-500 mt-1">Find collaborators, book sessions and get paid.</p>
          <Link href="/signup" className="mt-4 block py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700">Join GRID free</Link>
          <Link href="/login" className="mt-2 block py-2 rounded-full font-bold border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">Log in</Link>
        </div>
      )}

      {me && tier !== "premium" && (
        <Link href="/pro" className={`${card} p-4 flex items-start gap-3 hover:border-emerald-400 transition-colors`}>
          <span className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center flex-none" aria-hidden="true">
            {tier === "pro" ? <Crown className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
          </span>
          <span>
            <span className="block text-sm font-bold text-gray-900 dark:text-white">{tier === "pro" ? "Go Premium" : "Try GRID Pro"}</span>
            <span className="block text-xs text-gray-500">{tier === "pro" ? "Half the selling fee, a monthly Boost and see who viewed your profile." : "Unlimited gig applications, all your matches and a Pro badge."}</span>
          </span>
        </Link>
      )}

      <nav aria-label="Shortcuts" className={`${card} p-2`}>
        <ul className="text-sm font-semibold text-gray-700 dark:text-gray-300">
          <li><LiveSidebarLink className={NAV_LINK} /></li>
          {LINKS.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link href={href} className={NAV_LINK}>
                <Icon className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                <span className="group-hover:text-emerald-700 dark:group-hover:text-emerald-400">{label}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link href="/tools" className={NAV_LINK}>
              <LayoutGrid className="w-5 h-5 text-emerald-600" aria-hidden="true" />
              <span className="group-hover:text-emerald-700 dark:group-hover:text-emerald-400">All tools</span>
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
