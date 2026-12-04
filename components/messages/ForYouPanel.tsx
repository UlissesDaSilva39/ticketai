"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Headphones, Megaphone, Radio } from "lucide-react";
import SponsoredCard from "@/components/ads/SponsoredCard";
import { initials } from "@/lib/display";
import { gbp, type ShopItem } from "@/lib/posts/shop";

type Data = { people: { id: string; name: string; username: string | null; avatar: string | null; sub: string }[]; session: { id: string; title: string; live: boolean; label: string } | null; item: ShopItem | null };
const card = "rounded-xl border border-gray-200 dark:border-zinc-800 p-4";
const label = "text-xs font-bold uppercase tracking-wide text-gray-500";

/** Under "Your messages" when no chat is open: things worth doing next on GRID. */
export default function ForYouPanel() {
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [waiting, setWaiting] = useState<{ quoteId: string; title: string; pence: number; seller: string; href: string }[]>([]);
  useEffect(() => {
    let live = true;
    fetch("/api/messages/for-you", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => live && setD(x))
      .catch(() => undefined);
    fetch("/api/messages/deals", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { waiting: [] }))
      .then((x) => live && setWaiting(x.waiting ?? []))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  async function message(id: string) {
    setBusy(id);
    setErr("");
    const r = await fetch("/api/messages/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ otherUserId: id }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(null);
    if (r?.ok && j.conversationId) {
      router.push(`/messages/${j.conversationId}`);
      router.refresh();
    } else setErr(j.error || "Couldn't start the chat.");
  }

  return (
    <div className="mt-6 w-full max-w-2xl grid gap-3 sm:grid-cols-2 text-left" data-testid="for-you">
      {waiting.length > 0 && (
        <div className="sm:col-span-2 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-4 flex flex-wrap items-center justify-between gap-3" data-testid="deal-waiting">
          <span className="text-sm text-amber-900 dark:text-amber-200">
            <b>{waiting.length === 1 ? "1 booking offer is waiting for you." : `${waiting.length} booking offers are waiting for you.`}</b>{" "}
            {waiting[0].seller}: {waiting[0].title} · {gbp(waiting[0].pence)}
          </span>
          <Link href={waiting[0].href} className="rounded-full bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-sm font-bold text-white whitespace-nowrap">Review &amp; pay securely</Link>
        </div>
      )}
      {d && d.people.length > 0 && (
        <div className={card}>
          <p className={label}>People you follow</p>
          {d.people.map((p) => (
            <div key={p.id} className="mt-2 flex items-center gap-2">
              {p.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.avatar} alt="" className="h-9 w-9 rounded-full object-cover" />
              ) : (
                <span className="h-9 w-9 rounded-full bg-emerald-700 text-white grid place-items-center text-xs font-bold">{initials(p.name)}</span>
              )}
              <span className="flex-1 min-w-0 text-sm"><b className="block truncate text-gray-900 dark:text-white">{p.name}</b><span className="block truncate text-xs text-gray-500">{p.sub}</span></span>
              <button type="button" onClick={() => message(p.id)} disabled={!!busy} className="rounded-full border border-gray-300 dark:border-zinc-700 px-3 py-1 text-xs font-bold hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-60">{busy === p.id ? "…" : "Message"}</button>
            </div>
          ))}
          {err && <p role="alert" className="mt-2 text-xs text-red-600">{err} <Link href="/pro" className="underline">See plans</Link></p>}
        </div>
      )}
      {d?.session && (
        <div className={card}>
          <p className={label}>{d.session.live ? "Live now" : "GRID Sessions"}</p>
          <p className="mt-2 text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Radio className={`w-4 h-4 ${d.session.live ? "text-red-600" : "text-emerald-600"}`} aria-hidden="true" />{d.session.title}</p>
          <p className="text-xs text-gray-500">{d.session.label}</p>
          <Link href={`/live/${d.session.id}`} className="mt-3 inline-flex rounded-full bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">{d.session.live ? "Join now" : "See session"}</Link>
        </div>
      )}
      {d?.item && (
        <div className={card}>
          <p className={label}>From the Shop</p>
          <Link href="/marketplace?tab=digital" className="mt-2 flex items-center gap-3 group">
            {d.item.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.item.cover} alt="" className="h-12 w-12 rounded-lg object-cover" />
            ) : (
              <span className="h-12 w-12 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-800 grid place-items-center text-white" aria-hidden="true"><Headphones className="w-5 h-5" /></span>
            )}
            <span className="flex-1 min-w-0 text-sm"><b className="block truncate text-gray-900 dark:text-white group-hover:underline">{d.item.title}</b><span className="block text-xs text-gray-500">{[d.item.label, d.item.proof].filter(Boolean).join(" · ")}</span></span>
            {d.item.pricePence !== null && <b className="text-gray-900 dark:text-white">{gbp(d.item.pricePence)}</b>}
          </Link>
        </div>
      )}
      <div className={card}>
        <p className={label}>Promote</p>
        <p className="mt-2 text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Megaphone className="w-4 h-4 text-emerald-600" aria-hidden="true" />Get booked faster</p>
        <p className="text-xs text-gray-500">Boost your profile or a post so promoters and artists find you.</p>
        <Link href="/boost" className="mt-3 inline-flex rounded-full border border-gray-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold hover:border-emerald-500 hover:text-emerald-700">Boost</Link>
      </div>
      <div className="sm:col-span-2"><SponsoredCard /></div>
    </div>
  );
}
