"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Crown, ShieldCheck, Sparkles, X } from "lucide-react";
import ChatItemCard from "./ChatItemCard";
import { gbp, type ShopItem } from "@/lib/posts/shop";

type Deal = { services: ShopItem[]; products: ShopItem[]; licences: ShopItem[]; event: ShopItem | null; backstage: { fromPence: number; href: string } | null; demo: { pence: number; href: string } | null; shopHref: string | null; empty: boolean };
const KEY = "grid:deal-panel:closed";
export const DEAL_TOGGLE = "grid:deal-toggle";
export const DEAL_READY = "grid:deal-ready";

const section = "text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 mb-1.5";

/**
 * "Work with {name}": what the other person sells on GRID, next to the chat.
 * Wide screens: a side column (can be closed; remembered). Smaller screens: opens as a drawer
 * from the "Shop & hire" button in the chat header.
 */
export default function DealPanel({ otherId, otherName, currentUserId }: { otherId: string; otherName: string; currentUserId: string }) {
  const [deal, setDeal] = useState<Deal | null>(null);
  const [closed, setClosed] = useState(false);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    let live = true;
    // Remembered "closed" choice (read after mount; storage can be blocked in private mode).
    const t = setTimeout(() => {
      try {
        if (live) setClosed(localStorage.getItem(KEY) === "1");
      } catch {}
    }, 0);
    fetch(`/api/messages/deal?userId=${otherId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live) return;
        setDeal(d);
        window.dispatchEvent(new CustomEvent(DEAL_READY, { detail: { empty: !d || d.empty, demo: d?.demo ?? null, services: d?.services ?? [] } }));
      })
      .catch(() => undefined);
    const toggle = () => {
      if (window.matchMedia("(min-width: 1280px)").matches) {
        setClosed(false);
        try {
          localStorage.removeItem(KEY);
        } catch {}
      } else setDrawer((x) => !x);
    };
    window.addEventListener(DEAL_TOGGLE, toggle);
    return () => {
      live = false;
      clearTimeout(t);
      window.removeEventListener(DEAL_TOGGLE, toggle);
    };
  }, [otherId]);

  if (!deal || deal.empty) return null;
  const first = otherName.split(" ")[0];
  const close = () => {
    setClosed(true);
    setDrawer(false);
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  };

  const body = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="font-bold text-gray-900 dark:text-white">Work with {first}</p>
        <button type="button" onClick={drawer ? () => setDrawer(false) : close} aria-label="Close" className="grid h-7 w-7 place-items-center rounded-full text-gray-500 hover:bg-gray-200 dark:hover:bg-zinc-800"><X className="w-4 h-4" aria-hidden="true" /></button>
      </div>
      {deal.services.length > 0 && <div><p className={section}>Hire</p><div className="space-y-2">{deal.services.map((i) => <ChatItemCard key={i.id} item={i} currentUserId={currentUserId} compact />)}</div></div>}
      {deal.products.length > 0 && <div><p className={section}>Shop</p><div className="space-y-2">{deal.products.map((i) => <ChatItemCard key={i.id} item={i} currentUserId={currentUserId} compact />)}</div></div>}
      {deal.licences.length > 0 && <div><p className={section}>Licences</p><div className="space-y-2">{deal.licences.map((i) => <ChatItemCard key={i.id} item={i} currentUserId={currentUserId} compact />)}</div></div>}
      {deal.event && <div><p className={section}>Next show</p><ChatItemCard item={deal.event} currentUserId={currentUserId} compact /></div>}
      {deal.backstage && (
        <div className="rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3">
          <p className={section}>Backstage</p>
          <p className="text-sm text-gray-700 dark:text-gray-300">Exclusive posts and early releases from {first}.</p>
          <Link href={deal.backstage.href} className="mt-2 flex items-center justify-center gap-1 rounded-full border border-gray-300 dark:border-zinc-700 py-1.5 text-xs font-bold hover:border-emerald-500 hover:text-emerald-700"><Crown className="w-3.5 h-3.5" aria-hidden="true" />Join from {gbp(deal.backstage.fromPence)}/month</Link>
        </div>
      )}
      {deal.demo && (
        <div className="rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3">
          <p className={section}>Send your music</p>
          <p className="text-sm text-gray-700 dark:text-gray-300">{first} reviews demos. Reply guaranteed in 7 days, or you&apos;re refunded.</p>
          <Link href={deal.demo.href} className="mt-2 flex items-center justify-center gap-1 rounded-full border border-gray-300 dark:border-zinc-700 py-1.5 text-xs font-bold hover:border-emerald-500 hover:text-emerald-700"><Sparkles className="w-3.5 h-3.5" aria-hidden="true" />Send a demo · {gbp(deal.demo.pence)}</Link>
        </div>
      )}
      <p className="text-[11px] text-gray-500 flex items-start gap-1"><ShieldCheck className="w-3.5 h-3.5 flex-none text-emerald-600" aria-hidden="true" />Buying on GRID: secure payment, and services are paid only when you approve the work.</p>
      {deal.shopHref && <Link href={deal.shopHref} className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See {first}&apos;s profile <ChevronRight className="w-4 h-4" aria-hidden="true" /></Link>}
    </div>
  );

  return (
    <>
      {!closed && <aside aria-label={`Work with ${first}`} className="hidden xl:block w-72 flex-none overflow-y-auto border-l border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-950 p-4" data-testid="deal-panel">{body}</aside>}
      {drawer && (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label={`Work with ${first}`}>
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <div className="absolute right-0 top-0 h-full w-[88%] max-w-sm overflow-y-auto bg-gray-50 dark:bg-zinc-950 p-4 shadow-xl">{body}</div>
        </div>
      )}
    </>
  );
}

/** "Shop & hire" button in the chat header: shown when the other person sells something on GRID. */
export function DealToggle({ otherName }: { otherName: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const ready = (e: Event) => setShow(!(e as CustomEvent<{ empty: boolean }>).detail.empty);
    window.addEventListener(DEAL_READY, ready);
    return () => window.removeEventListener(DEAL_READY, ready);
  }, []);
  if (!show) return null;
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(DEAL_TOGGLE))} className="rounded-full border border-emerald-600 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20" data-testid="deal-toggle">
      {otherName.split(" ")[0]}&apos;s shop
    </button>
  );
}
