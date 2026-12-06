"use client";

import Link from "next/link";
import { Headphones, Radio, Rocket, ShoppingBag, Star, X } from "lucide-react";
import { useState } from "react";
import RemindButton from "@/components/sessions/RemindButton";
import { gbp, type ShopItem } from "@/lib/posts/shop";

export type ExtraSession = { id: string; title: string; host: string; live: boolean; label: string; format: string; ticketPence: number | null; priorityPence: number | null; going: number; mine: boolean };
export type ExtraPerson = { featured: boolean; track: { id: string; title: string; audio: string } | null; service: { title: string; pricePence: number | null; priceFrom: boolean; href: string } | null };
export type NetworkExtrasData = {
  sessions: ExtraSession[]; sessionsScope: "network" | "grid";
  services: (ShopItem & { seller: string })[]; servicesScope: "network" | "popular";
  shop: (ShopItem & { seller: string })[];
  people: Record<string, ExtraPerson>;
};

const box = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4";
const GRADS = ["from-sky-400 to-indigo-700", "from-emerald-400 to-emerald-800", "from-amber-400 to-rose-600", "from-fuchsia-400 to-purple-800", "from-zinc-500 to-zinc-900"];
const grad = (id: string) => GRADS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADS.length];

function Cover({ src, id, className }: { src: string | null; id: string; className: string }) {
  const [bad, setBad] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  if (src && !bad) return <img src={src} alt="" onError={() => setBad(true)} className={`${className} object-cover`} />;
  return <span className={`${className} block bg-gradient-to-br ${grad(id)}`} aria-hidden="true" />;
}

function Head({ icon, title, href, link }: { icon: React.ReactNode; title: string; href: string; link: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-1.5">{icon}{title}</h2>
      <Link href={href} className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap">{link}</Link>
    </div>
  );
}

/** "Live & upcoming": GRID Sessions from your network (or across GRID when your network has none). */
export function SessionsRow({ d }: { d: NetworkExtrasData }) {
  if (!d.sessions.length) return null;
  return (
    <section className={box} data-testid="net-sessions">
      <Head icon={<Radio className="w-4 h-4 text-red-600" aria-hidden="true" />} title={d.sessionsScope === "network" ? "Live & upcoming from your network" : "Live & upcoming on GRID"} href="/sessions" link="All sessions" />
      <ul className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {d.sessions.map((s) => (
          <li key={s.id} className="rounded-xl border border-gray-200 dark:border-zinc-800 overflow-hidden flex flex-col">
            <Link href={`/live/${s.id}`} className={`block h-14 p-2 ${s.live ? "bg-gradient-to-br from-red-500 to-rose-800" : "bg-gradient-to-br from-emerald-600 to-zinc-900"}`}>
              <span className={`text-[10px] font-bold rounded px-1.5 py-0.5 ${s.live ? "bg-white text-red-600" : "bg-black/40 text-white"}`}>{s.live ? "● LIVE" : s.label}</span>
            </Link>
            <div className="p-2.5 flex flex-1 flex-col">
              <Link href={`/live/${s.id}`} className="text-sm font-bold leading-snug line-clamp-2 text-gray-900 dark:text-white hover:underline">{s.title}</Link>
              <span className="block text-[11px] text-gray-500 mt-0.5">{s.host} · {s.format}{s.ticketPence ? ` · ${gbp(s.ticketPence)} ticket` : s.priorityPence ? ` · priority questions ${gbp(s.priorityPence)}` : ""}</span>
              <span className="mt-auto pt-2">
                {s.live ? (
                  <Link href={`/live/${s.id}`} className="block text-center rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold py-1">Join now</Link>
                ) : s.ticketPence ? (
                  <Link href={`/live/${s.id}`} className="block text-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1">Get ticket · {gbp(s.ticketPence)}</Link>
                ) : (
                  <RemindButton id={s.id} initialMine={s.mine} initialGoing={s.going} signedIn className="w-full justify-center text-xs py-1" />
                )}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Hire from your network": GRID Services with ratings, prices and Book. */
export function HireSection({ d }: { d: NetworkExtrasData }) {
  if (!d.services.length) return null;
  return (
    <section className={box} data-testid="net-hire">
      <Head icon={<Headphones className="w-4 h-4 text-emerald-600" aria-hidden="true" />} title={d.servicesScope === "network" ? "Hire from your network" : "Popular on GRID Services"} href="/services" link="All services" />
      <p className="text-xs text-gray-500">Paid safely through GRID. Money is held until the job is done.</p>
      <ul className="mt-3 space-y-2">
        {d.services.map((s) => (
          <li key={s.id}>
            <Link href={s.action.href} className="flex items-center gap-3 rounded-xl border border-gray-100 dark:border-zinc-800 p-2.5 hover:border-emerald-400">
              <Cover src={s.cover} id={s.id} className="w-12 h-12 shrink-0 rounded-lg" />
              <span className="flex-1 min-w-0 text-sm">
                <b className="block truncate text-gray-900 dark:text-white">{s.title}</b>
                <span className="block truncate text-xs text-gray-500">{s.seller}{s.proof ? <> · <Star className="inline w-3 h-3 -mt-0.5 text-amber-500 fill-amber-500" aria-hidden="true" /> {s.proof.replace(" ★", "")}</> : null}</span>
              </span>
              {s.pricePence !== null && <b className="text-sm whitespace-nowrap text-gray-900 dark:text-white">{s.priceFrom ? "from " : ""}{gbp(s.pricePence)}</b>}
              <span className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5">Book</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "For sale in your network": gear, beats and packs from people you know. */
export function ShopSection({ d }: { d: NetworkExtrasData }) {
  if (!d.shop.length) return null;
  return (
    <section className={box} data-testid="net-shop">
      <Head icon={<ShoppingBag className="w-4 h-4 text-emerald-600" aria-hidden="true" />} title="For sale in your network" href="/marketplace" link="Marketplace" />
      <ul className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
        {d.shop.map((s) => (
          <li key={s.id}>
            <Link href={s.action.href} className="block rounded-xl border border-gray-200 dark:border-zinc-800 overflow-hidden hover:border-emerald-400">
              <Cover src={s.cover} id={s.id} className="w-full h-20" />
              <span className="block p-2.5">
                <b className="block text-sm truncate text-gray-900 dark:text-white">{s.title}</b>
                <span className="block text-[11px] text-gray-500 truncate">{s.seller}</span>
                <span className="mt-1.5 flex items-center justify-between gap-2">
                  <b className="text-sm text-gray-900 dark:text-white">{s.pricePence !== null ? gbp(s.pricePence) : s.free ? "Free" : ""}</b>
                  <span className="rounded-full bg-emerald-600 text-white text-[11px] font-bold px-2.5 py-1">{s.kind === "gear" ? "Buy" : s.action.label.split(" ")[0]}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Right-column promotion: boost your profile into "People you may know". */
export function BoostProfileCard() {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div className="relative bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" data-testid="boost-profile">
      <button type="button" onClick={() => setHidden(true)} className="absolute top-3 right-3 text-gray-400 hover:text-gray-600" aria-label="Hide"><X className="w-4 h-4" /></button>
      <span className="text-[10px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 rounded px-1.5 py-0.5">Promoted</span>
      <p className="mt-2 font-bold text-gray-900 dark:text-white flex items-center gap-1"><Rocket className="w-4 h-4 text-emerald-600" aria-hidden="true" />Be the first face people see</p>
      <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Boost your profile to the top of &ldquo;People you may know&rdquo;, with a Featured label, for promoters, venues and artists.</p>
      <Link href="/boost" data-cta="network-boost-profile" className="mt-3 block text-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-1.5">Boost my profile</Link>
    </div>
  );
}

