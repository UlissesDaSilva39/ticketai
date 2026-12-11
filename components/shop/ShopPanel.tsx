"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Crown, ShieldCheck, ShoppingBag, Ticket, X } from "lucide-react";
import { gbp, type ShopItem } from "@/lib/posts/shop";

type Deal = { services: ShopItem[]; products: ShopItem[]; licences: ShopItem[]; event: ShopItem | null; backstage: { fromPence: number; href: string } | null; shopHref: string | null; empty: boolean };

/** One row in the shop panel: picture, title, price and the same buy button as the feed's product cards. */
function Row({ item, back }: { item: ShopItem; back: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const price = item.free ? "Free" : item.pricePence !== null ? `${item.priceFrom ? "From " : ""}${gbp(item.pricePence)}` : null;
  async function buy() {
    setBusy(true); setErr(null);
    const r = await fetch("/api/marketplace/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ listingId: item.id }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (r?.status === 401) return router.push(`/login?redirect=${encodeURIComponent(back)}`);
    if (!r?.ok || !d?.url) { setBusy(false); return setErr(d?.error || "Couldn't start checkout. Try again."); }
    window.location.assign(d.url);
  }
  const btn = "text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-3 py-1.5 whitespace-nowrap disabled:opacity-60";
  return (
    <li className="rounded-lg border border-gray-200 dark:border-zinc-700 p-2.5" data-testid="shop-row">
      <div className="flex items-center gap-3">
        {item.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.cover} alt="" loading="lazy" className="w-12 h-12 rounded-lg object-cover shrink-0" />
        ) : <span className={`w-12 h-12 rounded-lg grid place-items-center shrink-0 ${item.kind === "event" ? "bg-indigo-100 text-indigo-700" : "bg-gradient-to-br from-emerald-400 to-teal-600 text-white"}`} aria-hidden="true">{item.kind === "event" ? <Ticket className="w-5 h-5" /> : <ShoppingBag className="w-5 h-5" />}</span>}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{item.title}</p>
          <p className="text-xs text-gray-500 truncate">{[item.label, item.detail, item.proof].filter(Boolean).join(" · ")}</p>
        </div>
        {price && <span className="text-sm font-bold text-gray-900 dark:text-white whitespace-nowrap">{price}</span>}
        {item.action.checkout ? <button type="button" onClick={buy} disabled={busy} className={btn}>{busy ? "…" : item.action.label}</button> : <Link href={item.action.href} className={btn}>{item.action.label}</Link>}
      </div>
      {err && <p role="alert" className="mt-1 text-xs text-red-600">{err}</p>}
    </li>
  );
}

/** "<name>'s shop" side panel: what a creator sells, without leaving the page. */
export default function ShopPanel({ userId, name, onClose }: { userId: string; name: string; onClose: () => void }) {
  const first = name.split(" ")[0] || name;
  const [d, setD] = useState<Deal | null>(null);
  const [err, setErr] = useState(false);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    let alive = true;
    fetch(`/api/messages/deal?userId=${userId}`, { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => alive && setD(j))
      .catch(() => alive && setErr(true));
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", esc);
    return () => { alive = false; window.removeEventListener("keydown", esc); };
  }, [userId]);
  const back = typeof window !== "undefined" ? window.location.pathname : "/home";
  const items = d ? [...d.products, ...d.licences, ...(d.event ? [d.event] : [])] : [];
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`${first}'s shop`} data-testid="shop-panel">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <aside className="absolute right-0 top-0 h-full w-full sm:w-[400px] overflow-y-auto bg-white dark:bg-zinc-900 shadow-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><ShoppingBag className="w-4 h-4 text-emerald-600" aria-hidden="true" />{first}&apos;s shop</p>
          <button type="button" onClick={onClose} aria-label="Close shop" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button>
        </div>
        {!d && !err && <div className="space-y-2" aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-lg bg-gray-100 dark:bg-zinc-800 animate-pulse" />)}</div>}
        {err && <p className="text-sm text-gray-600 dark:text-gray-400">Couldn&apos;t load the shop. Try again.</p>}
        {d && (
          <>
            {items.length > 0 && <ul className="space-y-2">{items.map((i) => <Row key={`${i.kind}:${i.id}`} item={i} back={back} />)}</ul>}
            {d.services.map((s) => (
              <Link key={s.id} href={s.action.href} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 dark:bg-zinc-800 p-2.5 text-sm text-gray-800 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">
                <span className="min-w-0 truncate"><CalendarDays className="inline w-4 h-4 text-emerald-600 mr-1 -mt-0.5" aria-hidden="true" />Hire {first}: <b>{s.title}</b>{s.pricePence !== null ? ` · from ${gbp(s.pricePence)}` : ""}</span>
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">Book</span>
              </Link>
            ))}
            {d.backstage && (
              <Link href={d.backstage.href} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 dark:bg-zinc-800 p-2.5 text-sm text-gray-800 dark:text-gray-200 hover:bg-emerald-50">
                <span><Crown className="inline w-4 h-4 text-amber-500 mr-1 -mt-0.5" aria-hidden="true" />{first}&apos;s Backstage · {gbp(d.backstage.fromPence)}/mo</span>
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Join</span>
              </Link>
            )}
            {d.empty && <p className="text-sm text-gray-600 dark:text-gray-400">{first} isn&apos;t selling anything right now.</p>}
            <p className="text-[11px] text-gray-500 flex items-center gap-1"><ShieldCheck className="w-3 h-3" aria-hidden="true" />Payment held by GRID until you get it{d.shopHref ? <> · <Link href={d.shopHref} className="underline hover:text-gray-700">See everything →</Link></> : null}</p>
          </>
        )}
      </aside>
    </div>
  );
}

/** The green "Shop · 5" button: opens the panel (signed in) or the creator's profile (signed out). */
export function ShopButton({ userId, name, username, count, signedIn, className }: { userId: string; name: string; username: string | null; count: number; signedIn: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const cls = className ?? "inline-flex items-center gap-1.5 h-9 px-3 sm:px-4 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700";
  const inner = <><ShoppingBag className="w-4 h-4" aria-hidden="true" /><span className="sr-only sm:not-sr-only">Shop</span>{count > 0 && <span className="sm:-ml-0.5">{" · "}{count}</span>}</>;
  if (!signedIn) return username ? <Link href={`/u/${username}`} className={cls} data-testid="shop-button">{inner}</Link> : null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cls} data-testid="shop-button" aria-label={`${name.split(" ")[0]}'s shop, ${count} item${count === 1 ? "" : "s"}`}>{inner}</button>
      {open && <ShopPanel userId={userId} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}
