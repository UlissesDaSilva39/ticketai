"use client";

// GRID Network marketplace: "Work with people in your network", the hero numbers,
// featured job posts, pitch packs and the invite reward card.
import { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Briefcase, Crown, Gift, Headphones, MessageCircle, Pin, Send, ShieldCheck, Star } from "lucide-react";
import { initials } from "@/lib/display";

type Card = {
  id: string; name: string; username: string | null; avatar: string | null; role: string; city: string | null; inNetwork: boolean; nearMe: boolean;
  book: { href: string; title: string; fromPence: number | null } | null; demo: { href: string; pence: number } | null; message: { href: string; pence: number } | null;
  hiring: { count: number; href: string } | null; rating: number | null; reviews: number; booked: number; verified: boolean;
};
type Work = { cards: Card[]; stats: { earnedPence: number; requests: number; views: number }; featured: { id: string; title: string; org: string | null; category: string | null; location: string | null; compensation: string | null }[] };

const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";

// One request shared by every piece on the page.
let workPromise: Promise<Work | null> | null = null;
function useWork() {
  const [w, setW] = useState<Work | null>(null);
  useEffect(() => {
    let live = true;
    workPromise ??= fetch("/api/network/work", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    workPromise.then((x) => live && setW(x));
    return () => { live = false; };
  }, []);
  return w;
}

/** The three numbers in the Network header (only shown once there's something to show). */
export function NetworkStats() {
  const w = useWork();
  if (!w) return null;
  const s = w.stats;
  return (
    <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs" data-testid="network-stats">
      {[[gbp(s.earnedPence), "earned through GRID"], [String(s.requests), `booking request${s.requests === 1 ? "" : "s"} this month`], [String(s.views), "profile views (30 days)"]].map(([v, l]) => (
        <div key={l} className="rounded-lg bg-white/10 py-2 px-1"><b className="block text-lg text-white">{v}</b><span className="text-emerald-50/90">{l}</span></div>
      ))}
    </div>
  );
}

const FILTERS = [
  { id: "all", label: "All" },
  { id: "book", label: "Bookable" },
  { id: "demo", label: "Takes demos" },
  { id: "hiring", label: "Hiring now" },
  { id: "near", label: "Near me" },
] as const;

/** "Work with people in your network": what you can pay each person for on GRID. */
export function WorkWithNetwork() {
  const w = useWork();
  const [f, setF] = useState<(typeof FILTERS)[number]["id"]>("all");
  if (!w || !w.cards.length) return null;
  const shown = w.cards.filter((c) => f === "all" || (f === "book" ? !!c.book : f === "demo" ? !!c.demo : f === "hiring" ? !!c.hiring : c.nearMe));
  return (
    <section className={`${card} p-4`} data-testid="work-network">
      <h2 className="text-base font-bold text-gray-900 dark:text-white">Work with people in your network</h2>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Show">
        {FILTERS.map((x) => <button key={x.id} type="button" aria-pressed={f === x.id} onClick={() => setF(x.id)} className={`rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap ${f === x.id ? "bg-emerald-700 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`} data-testid="work-filter">{x.label}</button>)}
      </div>
      {shown.length === 0 ? <p className="mt-3 text-sm text-gray-500" data-testid="work-empty">Nobody here yet. Follow more people or try another filter.</p> : (
        <div className="mt-3 grid sm:grid-cols-2 gap-3">
          {shown.map((c) => (
            <div key={c.id} className="rounded-xl border border-gray-200 dark:border-zinc-800 p-3 flex flex-col" data-testid="work-card">
              <Link href={c.username ? `/u/${c.username}` : "#"} className="flex items-center gap-3">
                {c.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.avatar} alt="" className="h-12 w-12 rounded-full object-cover" />
                ) : <span className="h-12 w-12 rounded-full bg-emerald-700 text-white text-sm font-bold grid place-items-center">{initials(c.name)}</span>}
                <span className="min-w-0 flex-1"><b className="flex items-center gap-1 text-sm text-gray-900 dark:text-white truncate">{c.name}{c.verified && <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-label="Verified" />}</b><span className="block text-xs text-gray-500 truncate">{[c.role, c.city].filter(Boolean).join(" · ")}</span></span>
              </Link>
              <div className="mt-2 flex flex-wrap gap-1">
                {c.book && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold px-2 py-0.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />Taking bookings</span>}
                {c.demo && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-[11px] font-bold px-2 py-0.5">Listening to demos</span>}
                {c.hiring && <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 dark:bg-sky-900/30 text-sky-800 dark:text-sky-300 text-[11px] font-bold px-2 py-0.5">Hiring now</span>}
                {!c.inNetwork && <span className="rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 text-[11px] font-semibold px-2 py-0.5">Popular on GRID</span>}
              </div>
              {(c.rating || c.booked > 0) && <p className="mt-1 text-xs text-gray-500 flex items-center gap-1"><Star className="w-3 h-3 text-amber-400 fill-amber-400" aria-hidden="true" />{[c.rating ? `${c.rating.toFixed(1)} ★ · ${c.reviews} review${c.reviews === 1 ? "" : "s"}` : null, c.booked ? `booked ${c.booked}× on GRID` : null].filter(Boolean).join(" · ")}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {c.book && <Link href={c.book.href} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1" data-testid="work-book"><Headphones className="w-3.5 h-3.5" aria-hidden="true" />Book{c.book.fromPence ? ` · from ${gbp(c.book.fromPence)}` : ""}</Link>}
                {c.demo && <Link href={c.demo.href} className="rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-900 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1" data-testid="work-demo"><Send className="w-3.5 h-3.5" aria-hidden="true" />Send demo · {gbp(c.demo.pence)}</Link>}
                {c.message && <Link href={c.message.href} className="rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-900 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1" data-testid="work-priority"><Send className="w-3.5 h-3.5" aria-hidden="true" />Priority message · {gbp(c.message.pence)}</Link>}
                {c.hiring && <Link href={c.hiring.href} className="rounded-full bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1" data-testid="work-hiring"><Briefcase className="w-3.5 h-3.5" aria-hidden="true" />See open gigs · {c.hiring.count}</Link>}
                {!c.demo && c.username && <Link href={`/u/${c.username}`} className="rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />Profile</Link>}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-gray-500 flex items-center gap-1"><ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />Bookings are held by GRID until the work is done. Demos get a reply in 7 days or a refund.</p>
    </section>
  );
}

/** Featured job posts (paid), on the Network right column. */
export function FeaturedJobsCard() {
  const w = useWork();
  if (!w) return null;
  return (
    <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" data-testid="featured-jobs">
      <p className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1"><Pin className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />{w.featured.length ? "Featured opportunities" : "Hiring?"}</p>
      {w.featured.map((o) => (
        <Link key={o.id} href="/jobs" className="mt-3 block rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-900/10 p-2.5 hover:border-amber-400">
          <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Featured{o.category ? ` · ${o.category}` : ""}</p>
          <b className="block text-sm text-gray-900 dark:text-white">{o.title}</b>
          <span className="text-xs text-gray-600 dark:text-gray-400">{[o.org, o.location, o.compensation].filter(Boolean).join(" · ")}</span>
        </Link>
      ))}
      <p className="mt-3 text-xs text-gray-500">{w.featured.length ? "Hiring? " : "Post a gig or job, then "}<Link href="/jobs?post=1" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Feature your post from £9.99</Link> and it&apos;s pinned here and at the top of Jobs.</p>
    </section>
  );
}

export function PitchPackCard() {
  return (
    <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" data-testid="pitch-pack">
      <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Get heard by the industry</p>
      <p className="mt-2 text-sm text-gray-800 dark:text-gray-200"><b>Pitch pack:</b> send one track to curators, A&amp;R and labels in one go. <b>10% off</b> for 5 or more, and each one replies in 7 days or you&apos;re refunded.</p>
      <p className="mt-1 text-xs text-amber-800 dark:text-amber-300"><Crown className="w-3.5 h-3.5 inline" aria-hidden="true" /> Premium members save 20%.</p>
      <Link href="/promote" className="mt-3 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-900 text-sm font-bold px-4 py-2 inline-flex items-center gap-1"><Send className="w-4 h-4" aria-hidden="true" />Build a pitch pack</Link>
    </section>
  );
}

/** Invite friends: progress to a free Pro month, plus a month for every invited friend who goes Pro. */
export function InviteCard() {
  const [r, setR] = useState<{ path: string; joined: number; goal: number } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/referrals/me", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).then((j) => live && j?.path && setR(j)).catch(() => undefined);
    return () => { live = false; };
  }, []);
  if (!r) return null;
  const pct = Math.min(100, Math.round((Math.min(r.joined, r.goal) / r.goal) * 100));
  async function copy() {
    try { await navigator.clipboard.writeText(`${window.location.origin}${r!.path}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* blocked */ }
  }
  return (
    <section className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-900/20 p-4" data-testid="invite-card">
      <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5"><Gift className="w-4 h-4" aria-hidden="true" />Invite friends, get Pro free</p>
      <div className="mt-2 h-2 rounded-full bg-white dark:bg-zinc-800" role="progressbar" aria-valuenow={Math.min(r.joined, r.goal)} aria-valuemin={0} aria-valuemax={r.goal} aria-label="Friends joined"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
      <p className="mt-1 text-xs text-emerald-900 dark:text-emerald-200"><b>{Math.min(r.joined, r.goal)} of {r.goal}</b> friends joined · {r.goal} friends = 1 month of Pro</p>
      <p className="mt-2 text-xs text-emerald-900 dark:text-emerald-200"><b>New:</b> when a friend you invited starts paying for Pro or Premium, you get <b>another month free</b>.</p>
      <button type="button" onClick={copy} className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-2" data-testid="invite-copy"><span role="status">{copied ? "Link copied" : "Copy my invite link"}</span></button>
    </section>
  );
}
