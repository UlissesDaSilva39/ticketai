"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BadgePercent, ChevronLeft, ChevronRight, HandCoins, PackageCheck, ShieldCheck, Tag, Truck, X } from "lucide-react";

// Shop-window pieces for Marketplace Gear: the promo banner, the
// "How your money is protected" pop-up and the "Sell your gear" nudge.
// Every claim here matches how GRID Gear actually works (see lib/gear/catalog.ts).

const ls = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

type Slide = { id: string; tag: string; title: string; text: string; cta: string; bg: string; icon: React.ReactNode };

export function PromoBanner({ sellHref, onOffers, onProtection }: { sellHref: string; onOffers: () => void; onProtection: () => void }) {
  const slides: Slide[] = [
    { id: "sell", tag: "For sellers", title: "Turn gear you don't use into cash", text: "Free to list. You only pay 6% when it sells (3% on Premium). Paid straight to your GRID balance.", cta: "Sell your gear", bg: "from-emerald-700 to-emerald-500", icon: <Tag className="w-16 h-16" strokeWidth={1.5} /> },
    { id: "safe", tag: "GRID Buyer Protection", title: "Your money is held until your gear arrives", text: "Not sent in 7 days? Cancel for a full refund. Problem on arrival? Tell us and we hold the payment.", cta: "How it works", bg: "from-zinc-900 to-emerald-900", icon: <ShieldCheck className="w-16 h-16" strokeWidth={1.5} /> },
    { id: "offers", tag: "Make an offer", title: "Name your price on gear you love", text: "Lots of sellers accept offers. They have 48 hours to accept, counter or decline.", cta: "See gear that takes offers", bg: "from-emerald-900 to-emerald-600", icon: <HandCoins className="w-16 h-16" strokeWidth={1.5} /> },
  ];
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % slides.length), 7000);
    return () => clearInterval(t);
  }, [paused, slides.length]);
  const s = slides[i];
  const action = (
    s.id === "sell" ? <Link href={sellHref} className="inline-block px-5 py-2.5 rounded-lg text-sm font-bold bg-white text-emerald-800 hover:bg-emerald-50">{s.cta}</Link>
    : <button type="button" onClick={s.id === "safe" ? onProtection : onOffers} className="px-5 py-2.5 rounded-lg text-sm font-bold bg-white text-emerald-800 hover:bg-emerald-50">{s.cta}</button>
  );
  return (
    <section aria-roledescription="carousel" aria-label="GRID Gear highlights" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      className={`relative overflow-hidden rounded-xl bg-gradient-to-r ${s.bg} text-white shadow-sm transition-colors`}>
      <div className="flex items-center gap-6 px-6 sm:px-8 py-6 min-h-[164px]" aria-live={paused ? "polite" : "off"}>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">{s.tag}</p>
          <h2 className="mt-1 text-xl sm:text-2xl font-bold leading-tight">{s.title}</h2>
          <p className="mt-1 text-sm text-emerald-50/90 max-w-xl">{s.text}</p>
          <div className="mt-3">{action}</div>
        </div>
        <div className="hidden sm:grid place-items-center w-28 h-28 rounded-full bg-white/10 text-white shrink-0" aria-hidden="true">{s.icon}</div>
      </div>
      <div className="absolute bottom-3 right-4 flex items-center gap-1.5">
        <button type="button" onClick={() => setI((i + slides.length - 1) % slides.length)} aria-label="Previous" className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 grid place-items-center"><ChevronLeft className="w-4 h-4" /></button>
        {slides.map((x, n) => <button key={x.id} type="button" onClick={() => setI(n)} aria-label={`Show: ${x.tag}`} aria-current={n === i} className={`h-1.5 rounded-full transition-all ${n === i ? "w-5 bg-white" : "w-1.5 bg-white/50"}`} />)}
        <button type="button" onClick={() => setI((i + 1) % slides.length)} aria-label="Next" className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 grid place-items-center"><ChevronRight className="w-4 h-4" /></button>
      </div>
    </section>
  );
}

/** Pop-up: how GRID Buyer Protection works. */
export function ProtectionModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);
  if (!open) return null;
  const steps = [
    { icon: <ShieldCheck className="w-5 h-5" />, t: "You pay securely with Stripe", d: "No extra buyer fees. GRID holds the money, not the seller." },
    { icon: <Truck className="w-5 h-5" />, t: "The seller sends or hands over the gear", d: "Not sent within 7 days? Cancel and get a full refund." },
    { icon: <PackageCheck className="w-5 h-5" />, t: "You check it and confirm", d: "Something wrong? Report a problem and the payment stays on hold while we sort it out." },
    { icon: <BadgePercent className="w-5 h-5" />, t: "Then the seller gets paid", d: "Released when you confirm, or automatically 10 days after it's sent (3 days after collection)." },
  ];
  return (
    <div className="fixed inset-0 z-[80] bg-black/50 grid place-items-center p-4" onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="gp-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 shadow-xl p-6 outline-none">
        <div className="flex items-start justify-between gap-3">
          <h2 id="gp-title" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-emerald-600" aria-hidden="true" />GRID Buyer Protection</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700 dark:hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <ol className="mt-4 space-y-4">
          {steps.map((s, n) => (
            <li key={s.t} className="flex gap-3">
              <span className="w-9 h-9 shrink-0 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true">{s.icon}</span>
              <div><p className="text-sm font-bold text-gray-900 dark:text-white">{n + 1}. {s.t}</p><p className="text-sm text-gray-600 dark:text-gray-400">{s.d}</p></div>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-gray-500">Full details in our <Link href="/refund-policy" className="underline hover:text-emerald-700">Refund Policy</Link>.</p>
        <button type="button" onClick={onClose} className="mt-4 w-full py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white">Start browsing</button>
      </div>
    </div>
  );
}

const NUDGE_KEY = "grid:gear:sellNudge";
/** Small pop-up, bottom-left, once a week: "Got gear you don't use?". */
export function SellNudge({ sellHref }: { sellHref: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const last = Number(ls.get(NUDGE_KEY) || 0);
    if (Date.now() - last < 7 * 86400000) return;
    const t = setTimeout(() => setShow(true), 12000);
    return () => clearTimeout(t);
  }, []);
  const close = () => { ls.set(NUDGE_KEY, String(Date.now())); setShow(false); };
  if (!show) return null;
  return (
    <aside role="dialog" aria-labelledby="sn-title" className="fixed z-[70] bottom-4 left-4 right-4 sm:right-auto sm:w-80 rounded-2xl bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-900 shadow-xl p-4">
      <button type="button" onClick={close} aria-label="Close" className="absolute top-3 right-3 text-gray-400 hover:text-gray-700 dark:hover:text-white"><X className="w-4 h-4" /></button>
      <div className="flex gap-3">
        <span className="w-10 h-10 shrink-0 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Tag className="w-5 h-5" /></span>
        <div>
          <p id="sn-title" className="text-sm font-bold text-gray-900 dark:text-white pr-5">Got gear you don&apos;t use?</p>
          <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">List it in 2 minutes. It&apos;s free to list, and you only pay 6% when it sells.</p>
          <Link href={sellHref} onClick={close} className="mt-2 inline-block px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white">Sell your gear</Link>
        </div>
      </div>
    </aside>
  );
}
