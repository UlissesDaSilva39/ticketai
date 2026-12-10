"use client";

import Link from "next/link";
import { BadgeCheck, Lock, MessageSquare, Rocket, Users } from "lucide-react";
import { GROUP_CATEGORIES, compact, type Group } from "@/lib/groups/catalog";
import PromoSeen from "@/components/promote/PromoSeen";

export type GroupCardData = Omit<Group, "rules"> & { promoted?: boolean; my?: string | null };

const SHADES = ["from-emerald-500 to-emerald-700", "from-emerald-600 to-zinc-900", "from-teal-500 to-emerald-800", "from-emerald-400 to-teal-700", "from-zinc-700 to-emerald-700"];
export const shadeFor = (slug: string) => SHADES[[...slug].reduce((a, c) => a + c.charCodeAt(0), 0) % SHADES.length];

export function GroupAvatar({ group, size = "md" }: { group: Pick<Group, "name" | "slug">; size?: "md" | "lg" }) {
  return (
    <span aria-hidden="true" className={`flex-none grid place-items-center rounded-xl bg-gradient-to-br ${shadeFor(group.slug)} text-white font-bold ${size === "lg" ? "w-20 h-20 text-3xl ring-4 ring-white dark:ring-zinc-900" : "w-12 h-12 text-xl"}`}>
      {group.name.trim()[0]?.toUpperCase() ?? "G"}
    </span>
  );
}

export const ago = (iso: string | null) => {
  if (!iso) return null;
  const m = Math.round((Date.now() - +new Date(iso)) / 60000);
  if (m < 60) return m <= 1 ? "just now" : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d}d ago` : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export default function GroupCard({ g, onJoin, busy }: { g: GroupCardData; onJoin: (g: GroupCardData) => void; busy?: boolean }) {
  const joined = g.my && g.my !== "pending";
  return (
    <article className={`relative bg-white dark:bg-zinc-900 rounded-2xl border p-5 shadow-sm hover:shadow-md hover:border-emerald-400 transition flex flex-col ${g.promoted ? "border-emerald-300 dark:border-emerald-800" : "border-gray-200 dark:border-zinc-800"}`}>
      <div className="flex items-start gap-3">
        <GroupAvatar group={g} />
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-gray-900 dark:text-white leading-snug">
            <Link href={`/groups/${g.slug}`} className="hover:text-emerald-700 dark:hover:text-emerald-400 after:absolute after:inset-0">{g.name}</Link>
          </h3>
          <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1">{g.visibility === "private" ? <><Lock className="w-3 h-3" aria-hidden="true" /> Private</> : "Public"}</span>
            <span>· {GROUP_CATEGORIES[g.category]}</span>
            {g.city && <span>· {g.city}</span>}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-3">
        {g.official && <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300"><BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" /> GRID official</span>}
        {g.promoted && <><span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"><Rocket className="w-3 h-3" aria-hidden="true" /> Promoted</span><PromoSeen kind="group" id={g.id} /></>}
      </div>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 line-clamp-2 flex-1">{g.description}</p>
      <p className="text-xs text-gray-500 mt-3 flex items-center gap-3">
        <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" aria-hidden="true" /> {compact(g.member_count)} {g.member_count === 1 ? "member" : "members"}</span>
        <span className="inline-flex items-center gap-1"><MessageSquare className="w-3.5 h-3.5" aria-hidden="true" /> {compact(g.post_count)} posts</span>
        {g.last_post_at && <span>Active {ago(g.last_post_at)}</span>}
      </p>
      {joined ? (
        <Link href={`/groups/${g.slug}`} className="relative z-10 mt-4 w-full text-center text-sm font-bold py-2 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300">Joined · Open</Link>
      ) : g.my === "pending" ? (
        <span className="relative z-10 mt-4 w-full text-center text-sm font-bold py-2 rounded-full border border-gray-300 dark:border-zinc-700 text-gray-600 dark:text-gray-400">Request sent</span>
      ) : (
        <button type="button" disabled={busy} onClick={() => onJoin(g)} className="relative z-10 mt-4 w-full text-sm font-bold py-2 rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white disabled:opacity-60 transition-colors">
          {busy ? "Joining…" : g.visibility === "private" ? "Ask to join" : "Join group"}
        </button>
      )}
    </article>
  );
}
