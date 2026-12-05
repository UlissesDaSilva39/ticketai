"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Crown, X } from "lucide-react";
import { FEATURES } from "@/lib/entitlements/catalog";
import { PRO_LIMITS } from "@/lib/hooks/useProStatus";
import { useMe } from "@/lib/hooks/useMe";

const HIDE_KEY = "grid:promo-post:hidden-until";
type Tier = "free" | "pro" | "premium";

/** A "Promoted" post from GRID inviting free members to Pro, and Pro members to Premium. */
export default function PromoPost({ compact = false }: { compact?: boolean }) {
  const { me } = useMe();
  const [tier, setTier] = useState<Tier | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    let live = true;
    let until = 0;
    try { until = Number(localStorage.getItem(HIDE_KEY) || 0); } catch {}
    fetch("/api/messages/allowance", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live) return;
        setTier((d?.allowance?.tier as Tier) ?? null);
        setHidden(until > Date.now());
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, []);

  if (hidden || !tier || tier === "premium") return null;

  function hide() {
    setHidden(true);
    try { localStorage.setItem(HIDE_KEY, String(Date.now() + 7 * 864e5)); } catch {}
  }

  const firstTime = !me?.pro?.hadSubscription;
  const chats = FEATURES.new_chats_per_week.values;
  const toPremium = tier === "pro";
  const name = toPremium ? "GRID Premium" : "GRID Pro";
  const headline = toPremium
    ? "Unlimited new conversations and half the selling fees."
    : `Start ${chats.pro} new conversations a week instead of ${chats.free}.`;
  const body = toPremium
    ? "See who viewed your profile and get a free post boost every month, so promoters find you first."
    : "Get the Pro badge on your profile and posts, full analytics and an AI that answers fans on your GRID Link.";
  const perks = toPremium
    ? ["Unlimited new chats", "Who viewed your profile", `${FEATURES.seller_fee_rate.values.premium * 100}% selling fee`, "1 free boost a month"]
    : [`${chats.pro} new chats a week`, "Pro badge", "Profile & post analytics", `${FEATURES.ai_drafts_per_day.values.pro} AI drafts a day`];

  return (
    <div className="relative rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-left" data-testid="promo-post">
      <button type="button" onClick={hide} className="absolute top-3 right-3 rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-zinc-800 hover:text-gray-600" aria-label="Hide this for a week">
        <X className="w-4 h-4" />
      </button>
      <div className="flex items-center gap-2 pr-8">
        <span className="w-10 h-10 shrink-0 rounded-full bg-emerald-600 text-white grid place-items-center font-black text-[11px]" aria-hidden="true">GRID</span>
        <span className="text-sm min-w-0">
          <b className="text-gray-900 dark:text-white">{name}</b>
          <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 rounded px-1.5 py-0.5">Promoted</span>
          <span className="block text-xs text-gray-500">For artists &amp; industry on GRID</span>
        </span>
      </div>
      <p className="mt-3 text-sm text-gray-800 dark:text-gray-200"><b>{headline}</b> {body}</p>
      <ul className={`mt-2 grid grid-cols-1 ${compact ? "" : "sm:grid-cols-2"} gap-1 text-xs text-gray-700 dark:text-gray-300`}>
        {perks.map((x) => <li key={x} className="flex items-center gap-1"><Check className="w-3.5 h-3.5 shrink-0 text-emerald-600" aria-hidden="true" />{x}</li>)}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/pro" data-cta="messages-promo-trial" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-1.5 inline-flex items-center gap-1">
          <Crown className="w-4 h-4" aria-hidden="true" />{toPremium ? "Upgrade to Premium" : firstTime ? `Try Pro free for ${PRO_LIMITS.trialDays} days` : "Go Pro"}
        </Link>
        <Link href="/pro" className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-1.5 hover:border-emerald-500 hover:text-emerald-700">See plans</Link>
      </div>
    </div>
  );
}
