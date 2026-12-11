"use client";
import Link from "next/link";
import { Building2, CalendarCheck, CalendarDays, CreditCard, FileText, ShieldCheck, ShoppingBag, Sparkles, Store, TrendingUp, Users, type LucideIcon } from "lucide-react";
import { BIZ_EXPLORE, BIZ_MY_APPS, BIZ_SALES, BIZ_TALENT, type BizLink } from "@/lib/nav/business";

const ICONS: Record<string, LucideIcon> = { workspace: Building2, sell: Store, groups: Users, billing: CreditCard, epk: FileText, calendar: CalendarDays, book: Users, services: ShoppingBag, ai: Sparkles, insights: TrendingUp, offers: CalendarCheck };
const heading = "px-3 pt-1 pb-1.5 text-xs font-bold text-gray-500 uppercase tracking-wider";

function Row({ l, close, isNew }: { l: BizLink; close: () => void; isNew?: boolean }) {
  const Icon = ICONS[l.id] ?? Store;
  return (
    <Link href={l.href} onClick={close} className="flex gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors">
      <Icon className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-sm font-bold text-gray-900 dark:text-white">{l.label}{isNew && <span className="ml-1.5 text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700 px-1.5 rounded align-middle">New</span>}</span>
        <span className="block text-xs text-gray-500">{l.hint}</span>
      </span>
    </Link>
  );
}

/** The "For Business" panel: your apps on the left, more for business on the right. */
export default function BusinessMenu({ close }: { close: () => void }) {
  return (
    <div role="menu" aria-label="GRID Business" className="absolute top-14 right-0 w-[min(680px,calc(100vw-2rem))] max-h-[calc(100vh-5rem)] overflow-y-auto bg-white dark:bg-zinc-900 rounded-lg shadow-xl border border-gray-200 dark:border-zinc-800 z-50 grid sm:grid-cols-2">
      <div className="p-2 sm:border-r border-gray-100 dark:border-zinc-800">
        <p className={heading}>My apps</p>
        {BIZ_MY_APPS.map((l) => <Row key={l.id} l={l} close={close} />)}
        <p className={`${heading} mt-2 pt-3 border-t border-gray-100 dark:border-zinc-800`}>Talent</p>
        {BIZ_TALENT.map((l) => <Row key={l.id} l={l} close={close} isNew={l.id === "ai" || l.id === "insights"} />)}
        <p className={`${heading} mt-2 pt-3 border-t border-gray-100 dark:border-zinc-800`}>Sales</p>
        {BIZ_SALES.map((l) => <Row key={l.id} l={l} close={close} />)}
      </div>
      <div className="p-2 bg-gray-50/60 dark:bg-zinc-950/40">
        <p className={heading}>Explore more for business</p>
        {BIZ_EXPLORE.map((l) => (
          <Link key={l.id} href={l.href} onClick={close} className="block px-3 py-2 rounded-lg hover:bg-white dark:hover:bg-zinc-800 transition-colors">
            <span className={`text-sm font-bold flex items-center gap-1.5 ${l.id === "admin" ? "text-emerald-700 dark:text-emerald-400" : "text-gray-900 dark:text-white"}`}>
              {l.id === "admin" && <ShieldCheck className="w-4 h-4" aria-hidden="true" />}{l.label}
            </span>
            <span className="block text-xs text-gray-500">{l.hint}</span>
          </Link>
        ))}
        <div className="m-3 mt-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-900/20 p-3">
          <p className="text-sm font-bold text-gray-900 dark:text-white">Create a business page</p>
          <p className="text-xs text-gray-600 dark:text-gray-400">Label, venue, promoter, management or studio. Free.</p>
          <Link href="/workspace" onClick={close} className="inline-block mt-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-full">Create</Link>
        </div>
      </div>
    </div>
  );
}
