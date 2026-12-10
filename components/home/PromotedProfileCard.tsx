"use client";

// A boosted profile / press kit, shown once near the top of the Home feed with a "Promoted" label.
import Link from "next/link";
import { BadgeCheck, Rocket } from "lucide-react";
import FollowButton from "@/components/FollowButton";
import PromoSeen from "@/components/promote/PromoSeen";

export type PromotedProfile = { id: string; name: string; username: string; avatar: string | null; cover: string | null; line: string; followers: number };

export default function PromotedProfileCard({ p, signedIn }: { p: PromotedProfile; signedIn: boolean }) {
  const initials = p.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <article className="bg-white dark:bg-zinc-900 rounded-xl border border-emerald-300 dark:border-emerald-800 shadow-sm overflow-hidden" data-testid="promoted-profile">
      <div className="h-20 bg-gradient-to-r from-zinc-900 via-emerald-900 to-emerald-600 relative">
        {p.cover && /^https:\/\//.test(p.cover) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.cover} alt="" className="absolute inset-0 w-full h-full object-cover" />
        )}
        <span className="absolute top-2 left-3 inline-flex items-center gap-1 rounded bg-white/90 text-emerald-800 text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5"><Rocket className="w-3 h-3" aria-hidden="true" />Promoted</span><PromoSeen kind="profile" id={p.id} />
      </div>
      <div className="px-5 pb-4 flex flex-wrap items-start gap-x-4 gap-y-2">
        <Link href={`/u/${p.username}`} className="relative z-10 -mt-8 w-16 h-16 rounded-full ring-4 ring-white dark:ring-zinc-900 overflow-hidden bg-emerald-800 text-white font-bold text-xl grid place-items-center shrink-0">
          {p.avatar && /^https:\/\//.test(p.avatar) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.avatar} alt="" className="w-full h-full object-cover" />
          ) : initials}
        </Link>
        <div className="flex-1 min-w-[10rem] pt-2">
          <Link href={`/u/${p.username}`} className="font-bold text-gray-900 dark:text-white hover:underline inline-flex items-center gap-1">{p.name}<BadgeCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" /></Link>
          {p.line && <p className="text-xs text-gray-500 truncate">{p.line}</p>}
          <p className="text-xs text-gray-600 dark:text-gray-400"><b className="text-gray-900 dark:text-white">{p.followers.toLocaleString("en-GB")}</b> follower{p.followers === 1 ? "" : "s"}</p>
        </div>
        <div className="flex gap-2 pt-2">
          <Link href={`/epk/${p.username}`} className="rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-3 py-1.5" data-cta="promoted-profile-epk">Press kit</Link>
          <span className="[&>button]:!px-3 [&>button]:!py-1.5 [&>button]:!text-xs [&>button]:!gap-1 [&_svg]:!w-3.5 [&_svg]:!h-3.5"><FollowButton targetType="user" targetId={p.id} initialCount={p.followers} signedIn={signedIn} variant="grid" /></span>
        </div>
      </div>
      <p className="px-5 pb-3 text-[11px] text-gray-500">Want to be seen here? <Link href="/boost" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline" data-cta="promoted-profile-boost-yours">Boost your profile from £2.99</Link></p>
    </article>
  );
}
