"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldCheck, ShoppingBag } from "lucide-react";
import { gbp, ownerHref, type ShopItem } from "@/lib/posts/shop";

const LABEL: Record<ShopItem["kind"], string> = { listing: "Shop", gear: "Gear", service: "GRID Services", licence: "Licensing", event: "Tickets" };

/** A GRID item shared in a chat, with the same checkout as everywhere else on GRID. */
export default function ChatItemCard({ item, currentUserId, compact = false }: { item: ShopItem | null; currentUserId: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!item || !item.available) {
    return <p className="mt-2 rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 px-3 py-2 text-xs text-gray-500 flex items-center gap-1.5"><ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />This item is no longer on sale.</p>;
  }
  const mine = item.sellerId === currentUserId;
  const price = item.free ? "Free" : item.pricePence !== null ? `${item.priceFrom ? "from " : ""}${gbp(item.pricePence)}` : null;

  async function buy() {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/marketplace/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId: item!.id }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && d.url) return window.location.assign(d.url); // Stripe Checkout
    setBusy(false);
    setErr(d.error || "Couldn't start checkout.");
  }

  const btn = "flex-1 inline-flex items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60";
  return (
    <div className={`${compact ? "" : "mt-2"} rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3 text-left text-gray-900 dark:text-gray-100`} data-testid="chat-item-card">
      <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{LABEL[item.kind]} · {item.label}</p>
      <div className="mt-1 flex items-center gap-3">
        {item.cover && !compact && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.cover} alt="" className="h-11 w-11 rounded-lg object-cover flex-none" />
        )}
        <span className="min-w-0 flex-1">
          <b className="block truncate text-sm">{item.title}</b>
          {(item.detail || item.proof) && <span className="block truncate text-xs text-gray-500">{[item.proof, item.detail].filter(Boolean).join(" · ")}</span>}
        </span>
        {price && <b className="text-sm flex-none">{price}</b>}
      </div>
      <div className="mt-2 flex gap-2">
        {mine ? (
          <Link href={ownerHref(item)} className="flex-1 inline-flex items-center justify-center rounded-full border border-gray-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold hover:border-emerald-500">Your listing · manage</Link>
        ) : item.action.checkout ? (
          <button type="button" onClick={buy} disabled={busy} className={btn}>{busy ? "Opening checkout…" : `${item.action.label}${price ? ` · ${price}` : ""}`}</button>
        ) : (
          <Link href={item.action.href} className={btn}>{item.action.label}</Link>
        )}
      </div>
      {!compact && <p className="mt-1.5 text-[11px] text-gray-500 flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-emerald-600 flex-none" aria-hidden="true" />{item.safe}</p>}
      {err && <p role="alert" className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
}
