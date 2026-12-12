"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, CreditCard, Headphones, HelpCircle, Mail, Megaphone, Music2, Search, ShieldCheck, Sparkles, Store, Ticket, Wallet } from "lucide-react";
import { FAQ, type FaqItem } from "@/lib/faq";

const ICON: Record<string, typeof HelpCircle> = {
  start: Sparkles,
  payments: CreditCard,
  "services-buyers": Headphones,
  bookings: Ticket,
  "services-sellers": Store,
  earnings: Wallet,
  marketplace: Music2,
  fans: Sparkles,
  promote: Megaphone,
  safety: ShieldCheck,
};

/** Renders an answer: paragraphs, and "• " lines as a bullet list. */
function Answer({ lines }: { lines: string[] }) {
  const out: React.ReactNode[] = [];
  let bullets: string[] = [];
  const flush = (k: number) => {
    if (bullets.length) out.push(<ul key={`u${k}`} className="list-disc pl-5 space-y-1 my-2">{bullets.map((b) => <li key={b}>{b}</li>)}</ul>);
    bullets = [];
  };
  lines.forEach((l, i) => {
    if (l.startsWith("• ")) bullets.push(l.slice(2));
    else {
      flush(i);
      out.push(<p key={i} className="my-2">{l}</p>);
    }
  });
  flush(lines.length);
  return <div className="text-gray-700 dark:text-gray-300 leading-7">{out}</div>;
}

export default function FaqView() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());

  // A search passed in the link (/faq?q=refund), e.g. from Settings → Help Center.
  useEffect(() => {
    const q0 = new URLSearchParams(window.location.search).get("q");
    if (!q0) return;
    const t = setTimeout(() => setQ(q0.slice(0, 80)), 0);
    return () => clearTimeout(t);
  }, []);

  // Open (and scroll to) a question linked as /faq#question-id.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      t = setTimeout(() => {
        setQ("");
        setOpen((s) => new Set(s).add(id));
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", go);
    };
  }, []);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const sections = useMemo(
    () =>
      FAQ.map((s) => ({ ...s, items: s.items.filter((i: FaqItem) => !words.length || words.every((w) => `${i.q} ${i.a.join(" ")}`.toLowerCase().includes(w))) })).filter((s) => s.items.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q]
  );
  const toggle = (id: string) => setOpen((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950">
      <section className="bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white px-4 pt-12 pb-16">
        <div className="max-w-4xl mx-auto">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200 inline-flex items-center gap-1.5"><HelpCircle className="w-4 h-4" aria-hidden="true" /> Help &amp; FAQ</p>
          <h1 className="text-3xl sm:text-5xl font-bold mt-2">How can we help?</h1>
          <p className="text-emerald-50/90 mt-3 max-w-2xl">Simple answers about payments, fees, hiring and booking, getting paid and staying safe on GRID.</p>
          <div className="mt-6 max-w-2xl flex items-center gap-2 bg-white rounded-full p-1.5 pl-4">
            <Search className="w-5 h-5 text-gray-400 flex-none" aria-hidden="true" />
            <label htmlFor="faq-q" className="sr-only">Search help</label>
            <input id="faq-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “deposit”, “refund” or “get paid”" className="flex-1 min-w-0 py-2 text-gray-900 bg-transparent focus:outline-none" />
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 py-10 grid gap-8 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Help topics" className="lg:sticky lg:top-20 h-fit min-w-0">
          <ul className="flex lg:flex-col gap-2 overflow-x-auto pb-2 lg:pb-0">
            {FAQ.map((s) => {
              const Icon = ICON[s.id] ?? HelpCircle;
              return (
                <li key={s.id} className="flex-none">
                  <a href={`#${s.id}`} className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-emerald-50 dark:hover:bg-zinc-800 whitespace-nowrap">
                    <Icon className="w-4 h-4 text-emerald-600" aria-hidden="true" /> {s.title}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="space-y-8 min-w-0">
          {!sections.length && (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-8 text-center">
              <p className="font-semibold text-gray-900 dark:text-white">No answers match &ldquo;{q}&rdquo;.</p>
              <Link href="/contact" className="inline-block mt-3 font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Ask us instead →</Link>
            </div>
          )}
          {sections.map((s) => {
            const Icon = ICON[s.id] ?? HelpCircle;
            return (
              <section key={s.id} id={s.id} aria-labelledby={`h-${s.id}`} className="scroll-mt-24">
                <div className="flex items-center gap-3 mb-3">
                  <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Icon className="w-5 h-5" /></span>
                  <div>
                    <h2 id={`h-${s.id}`} className="text-xl font-bold text-gray-900 dark:text-white">{s.title}</h2>
                    <p className="text-sm text-gray-500">{s.intro}</p>
                  </div>
                </div>
                <ul className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 divide-y divide-gray-100 dark:divide-zinc-800">
                  {s.items.map((i) => {
                    const isOpen = open.has(i.id) || words.length > 0;
                    return (
                      <li key={i.id} id={i.id} className="scroll-mt-24">
                        <h3>
                          <button type="button" aria-expanded={isOpen} aria-controls={`a-${i.id}`} onClick={() => toggle(i.id)} className="w-full flex items-center justify-between gap-4 text-left px-5 py-4 font-semibold text-gray-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400">
                            {i.q}
                            <ChevronDown className={`w-5 h-5 flex-none text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                          </button>
                        </h3>
                        <div id={`a-${i.id}`} hidden={!isOpen} className="px-5 pb-4 -mt-1">
                          <Answer lines={i.a} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          <div className="rounded-2xl bg-zinc-900 text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-4">
            <span className="w-12 h-12 rounded-xl bg-emerald-600 grid place-items-center flex-none" aria-hidden="true"><Mail className="w-6 h-6" /></span>
            <div className="flex-1">
              <p className="font-bold text-lg">Still need help?</p>
              <p className="text-white/70 text-sm">A real person reads every message and replies within 2 working days.</p>
            </div>
            <Link href="/contact" className="px-5 py-2.5 rounded-full font-bold bg-white text-zinc-900 hover:bg-emerald-50 text-center">Contact us</Link>
          </div>
          <p className="text-xs text-gray-500">These answers are a simple guide. The <Link href="/terms" className="underline">Terms of Service</Link> and <Link href="/refund-policy" className="underline">Refund Policy</Link> are the full rules.</p>
        </div>
      </div>
    </div>
  );
}
