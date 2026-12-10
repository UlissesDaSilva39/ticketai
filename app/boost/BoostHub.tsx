"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BarChart3, Check, CircleCheck, Crown, Eye, Flame, Headphones, Megaphone, MousePointerClick, Radio, RefreshCw, Rocket, ShoppingBag, StickyNote, UserPlus, UserRound, UsersRound } from "lucide-react";
import { PROMO_KINDS, PROMO_PLANS, type PromoKind, type PromoPlan } from "@/lib/promote/catalog";
import { perDay, plansFor, pounds } from "@/lib/promote/boost-core";
import { useProStatus } from "@/lib/hooks/useProStatus";

type Item = { kind: PromoKind; id: string; title: string; sub: string; promotedUntil: string | null };
type Suggestion = { kind: PromoKind; id: string; title: string; reason: string };
type Result = { views: number; clicks: number; followers: number; usualFollowers: number; followersNote: string | null; extra: { label: string; value: number } | null };
type Boost = { id: string; kind: PromoKind; refId: string; title: string; href: string; gone: boolean; plan: string; amountPence: number; startsAt: string | null; endsAt: string | null; refundedPence: number; endedReason: string | null; result: Result };
type Hub = {
  me: { id: string; name: string; username: string | null; line: string; avatar: string | null; cover: string | null };
  reach: { profileViews: number; newFollowers: number; boostViews: number };
  members: number;
  items: Item[];
  suggestions: Suggestion[];
  running: Boost[];
  finished: Boost[];
};

const ICON: Record<PromoKind, typeof Rocket> = { profile: UserRound, live: Radio, listing: ShoppingBag, post: StickyNote, service: Headphones, group: UsersRound };
const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "");
const dayName = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const n = (x: number) => x.toLocaleString("en-GB");

export default function BoostHub() {
  const router = useRouter();
  const sp = useSearchParams();
  const { pro } = useProStatus();
  const [hub, setHub] = useState<Hub | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [pick, setPick] = useState<{ kind: PromoKind; id: string } | null>(null);
  const [plan, setPlan] = useState<PromoPlan>("3d");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  const report = sp.get("report");

  async function load() {
    const r = await fetch("/api/promote/hub", { cache: "no-store" });
    if (r.status === 401) return router.replace("/login?redirect=/boost");
    const d: Hub | null = await r.json().catch(() => null);
    if (!d) return;
    setHub(d);
    // Pre-select: a link to a specific item (?kind=&id=), else the top suggestion, else the first thing not already boosted.
    const k = sp.get("kind"), id = sp.get("id");
    setPick((cur) => {
      if (cur) return cur;
      const fromLink = d.items.find((i) => i.kind === k && i.id === id && !i.promotedUntil);
      if (fromLink) return { kind: fromLink.kind, id: fromLink.id };
      const s = d.suggestions[0];
      if (s) return { kind: s.kind, id: s.id };
      const free = d.items.find((i) => !i.promotedUntil);
      return free ? { kind: free.kind, id: free.id } : null;
    });
  }

  useEffect(() => {
    const status = sp.get("promoted");
    const sessionId = sp.get("session_id");
    (async () => {
      if (status === "success" && sessionId) {
        const r = await fetch("/api/promote/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionId }) });
        const d = await r.json().catch(() => ({}));
        setBanner(
          r.ok
            ? { ok: true, text: `Your ${PROMO_KINDS[d.kind as PromoKind]?.label.toLowerCase() ?? "item"} is now promoted until ${new Date(d.endsAt).toLocaleString("en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit" })}. Results show on the right as people see it.` }
            : { ok: true, text: "Payment received. Your boost will start in a moment." }
        );
        router.replace("/boost", { scroll: false });
      } else if (status === "cancelled") {
        setBanner({ ok: false, text: "Payment cancelled. You haven't been charged." });
        router.replace("/boost", { scroll: false });
      }
      load();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const picked = useMemo(() => hub?.items.find((i) => pick && i.kind === pick.kind && i.id === pick.id) ?? null, [hub, pick]);
  const plans = picked ? plansFor(picked.kind) : PROMO_PLANS;
  const chosen = plans.find((p) => p.id === plan) ?? plans[0];

  function choose(kind: PromoKind, id: string, planId?: string) {
    setPick({ kind, id });
    setError("");
    const allowed = plansFor(kind);
    const want = (planId as PromoPlan | undefined) ?? plan;
    setPlan(allowed.some((p) => p.id === want) ? want : allowed[allowed.length > 1 ? 1 : 0].id);
    document.getElementById("step-2")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function pay() {
    if (!picked) return;
    setBusy(true);
    setError("");
    const r = await fetch("/api/promote/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: picked.kind, refId: picked.id, plan: chosen.id, returnTo: "/boost" }) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) return router.push("/login?redirect=/boost");
    if (r.ok && d.url) return window.location.assign(d.url);
    setError(d.error || "Couldn't start checkout.");
    setBusy(false);
  }

  const reported = report ? [...(hub?.finished ?? []), ...(hub?.running ?? [])].find((b) => b.id === report) : null;
  const premium = pro?.tier === "premium";

  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1280px] px-4 py-6 grid grid-cols-12 gap-6">
        {/* LEFT */}
        <aside className="col-span-12 lg:col-span-3 space-y-3 order-2 lg:order-1">
          <div className={`${card} overflow-hidden`}>
            {hub?.me.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hub.me.cover} alt="" className="h-16 w-full object-cover" />
            ) : (
              <div className="h-16 bg-gradient-to-r from-emerald-600 to-emerald-500" />
            )}
            <div className="p-4 -mt-9 text-center">
              {hub?.me.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={hub.me.avatar} alt="" className="w-16 h-16 mx-auto rounded-full object-cover ring-4 ring-white dark:ring-zinc-900 bg-emerald-800" />
              ) : (
                <span className="w-16 h-16 mx-auto rounded-full bg-emerald-800 text-white grid place-items-center font-bold text-xl ring-4 ring-white dark:ring-zinc-900">{hub ? initials(hub.me.name) : ""}</span>
              )}
              <p className="font-bold mt-2 text-gray-900 dark:text-white">{hub?.me.name ?? " "}</p>
              {hub?.me.line && <p className="text-xs text-gray-500">{hub.me.line}</p>}
            </div>
            <div className="border-t border-gray-100 dark:border-zinc-800 p-4 text-sm space-y-2" data-testid="reach">
              <p className="text-xs font-bold uppercase text-gray-500">Your reach, last 7 days</p>
              <div className="flex justify-between"><span>Profile views</span><b>{hub ? n(hub.reach.profileViews) : "–"}</b></div>
              <div className="flex justify-between"><span>New followers</span><b>{hub ? n(hub.reach.newFollowers) : "–"}</b></div>
              <div className="flex justify-between"><span>Views from boosts</span><b>{hub ? n(hub.reach.boostViews) : "–"}</b></div>
            </div>
          </div>
          <div className={`${card} p-4 text-sm`}>
            <p className="font-bold flex items-center gap-1.5 text-gray-900 dark:text-white"><Crown className="w-4 h-4 text-violet-600" aria-hidden="true" />{premium ? "Your free boost this month" : "Free boost every month"}</p>
            <p className="text-gray-600 dark:text-gray-400 mt-1">
              {premium ? "Premium includes a free 24-hour post boost every month. Use it from the menu on any of your posts." : "Premium includes a free 24-hour post boost every month, and half the selling fee."}
            </p>
            {!premium && <Link href="/pro" className="mt-2 inline-block text-xs font-bold text-violet-700 dark:text-violet-400">See Premium →</Link>}
          </div>
        </aside>

        {/* MIDDLE */}
        <main className="col-span-12 lg:col-span-6 space-y-4 order-1 lg:order-2">
          <header className={`${card} p-5`}>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5"><Rocket className="w-3.5 h-3.5" aria-hidden="true" /> GRID Boost</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mt-1">Get seen by more of the music industry</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm">
              Your post, beat, live or profile goes to the top of GRID, with a Promoted label. One payment, no subscription.
              {hub && hub.members >= 500 ? <> Shown to everyone who opens that part of GRID while it runs: <b>{n(hub.members)} members</b> and growing.</> : <> Shown to everyone who opens that part of GRID while it runs.</>}
            </p>
          </header>

          {banner && (
            <p role="status" className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${banner.ok ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-900 dark:text-emerald-200" : "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-200"}`}>
              {banner.ok && <CircleCheck className="w-5 h-5 flex-none text-emerald-600" aria-hidden="true" />} {banner.text}
            </p>
          )}

          {reported && <Report b={reported} onAgain={(planId) => choose(reported.kind, reported.refId, planId)} />}

          <section className={`${card} p-5`} data-testid="step-1">
            <h2 className="font-bold text-gray-900 dark:text-white"><span className="text-emerald-700">1</span> · What do you want to boost?</h2>
            {!hub ? (
              <div className="mt-3 space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-gray-100 dark:bg-zinc-800 animate-pulse" />)}</div>
            ) : (
              <>
                {hub.suggestions.length > 0 && (
                  <>
                    <p className="text-xs font-bold uppercase text-amber-700 dark:text-amber-400 mt-3 flex items-center gap-1"><Flame className="w-3.5 h-3.5" aria-hidden="true" />Best to boost now</p>
                    <ul className="mt-2 space-y-2 text-sm" data-testid="suggestions">
                      {hub.suggestions.map((s) => (
                        <Choice key={`${s.kind}:${s.id}`} kind={s.kind} title={s.title} sub={s.reason} on={pick?.kind === s.kind && pick.id === s.id} onPick={() => choose(s.kind, s.id)} />
                      ))}
                    </ul>
                  </>
                )}
                <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-3 text-xs font-bold text-emerald-700 dark:text-emerald-400" data-testid="show-all">
                  {showAll ? "Hide the full list" : `Everything you can boost (${hub.items.length})`}
                </button>
                {(showAll || hub.suggestions.length === 0) && (
                  <ul className="mt-2 space-y-2 text-sm" data-testid="all-items">
                    {hub.items.map((it) => (
                      <Choice key={`${it.kind}:${it.id}`} kind={it.kind} title={it.title} sub={it.promotedUntil ? `${it.sub} · promoted until ${when(it.promotedUntil)}` : it.sub} on={pick?.kind === it.kind && pick.id === it.id} disabled={!!it.promotedUntil} onPick={() => choose(it.kind, it.id)} />
                    ))}
                  </ul>
                )}
                {hub.items.length <= 1 && (
                  <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
                    Post on <Link href="/home" className="font-semibold text-emerald-700 hover:underline">Home</Link>, list a beat in the <Link href="/marketplace" className="font-semibold text-emerald-700 hover:underline">Marketplace</Link> or <Link href="/live/new" className="font-semibold text-emerald-700 hover:underline">go live</Link> to have more to boost.
                  </p>
                )}
              </>
            )}
          </section>

          <section id="step-2" className={`${card} p-5`} data-testid="step-2">
            <h2 className="font-bold text-gray-900 dark:text-white"><span className="text-emerald-700">2</span> · For how long?</h2>
            <div role="radiogroup" aria-label="How long" className={`mt-3 grid gap-2 text-center ${plans.length === 1 ? "grid-cols-1" : "grid-cols-3"}`}>
              {plans.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={chosen.id === p.id} onClick={() => setPlan(p.id)} className={`rounded-xl p-3 border-2 ${chosen.id === p.id ? "border-emerald-500 bg-emerald-50/60 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                  <span className="block text-sm text-gray-600 dark:text-gray-400">{p.label}</span>
                  <span className="block text-2xl font-bold text-gray-900 dark:text-white">{pounds(p.pence)}</span>
                  <span className="block text-xs text-gray-500">{perDay(p)}</span>
                  {p.tag && <span className="block text-xs font-bold text-emerald-700 dark:text-emerald-400">{p.tag}</span>}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-gray-500">{picked?.kind === "live" ? "A live is boosted for 24 hours. " : ""}Exact prices, VAT included. No subscription, nothing renews.</p>
          </section>

          <section className={`${card} p-5`} data-testid="step-3">
            <h2 className="font-bold text-gray-900 dark:text-white"><span className="text-emerald-700">3</span> · Where it shows</h2>
            {picked ? (
              <div className="mt-3 grid sm:grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3">
                  <p className="text-xs font-bold text-gray-500">{PROMO_KINDS[picked.kind].where}</p>
                  <div className="mt-2 rounded-lg bg-zinc-900 text-white p-3 relative" data-testid="preview">
                    <span className="absolute top-2 left-2 text-[10px] font-bold bg-black/60 rounded px-1">Promoted</span>
                    <p className="mt-4 font-bold truncate">{picked.title}</p>
                    <p className="text-xs text-white/70 truncate">{hub?.me.name}{picked.kind === "live" ? " · 🔴 Live" : ` · ${PROMO_KINDS[picked.kind].label}`}</p>
                  </div>
                </div>
                <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3 text-xs text-gray-700 dark:text-gray-300 space-y-1.5">
                  <p className="font-bold text-gray-900 dark:text-white text-sm">What you get</p>
                  <p>✓ {PROMO_KINDS[picked.kind].where}</p>
                  <p>✓ A “Promoted” label, so it&apos;s clear and fair</p>
                  <p>✓ Results while it runs: views, clicks, new followers</p>
                  <p>✓ Ends on its own. Item removed early? Unused whole days are refunded.</p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-gray-500">Pick something to boost above.</p>
            )}
            <button type="button" onClick={pay} disabled={!picked || busy} className="mt-4 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 disabled:opacity-50" data-testid="pay">
              {busy ? "Opening secure checkout…" : `Boost for ${chosen.label} · ${pounds(chosen.pence)}`}
            </button>
            {error && <p role="alert" className="mt-2 text-sm text-red-600 text-center">{error}</p>}
            <p className="mt-2 text-center text-xs text-gray-500">Secure payment by Stripe</p>
          </section>

          <section className={`${card} p-5 text-sm`}>
            <h2 className="font-bold text-gray-900 dark:text-white">Questions</h2>
            <dl className="mt-2 space-y-2 text-gray-700 dark:text-gray-300">
              <div><dt className="font-semibold">Who sees it?</dt><dd>Everyone who opens that part of GRID while it runs, with a Promoted label.</dd></div>
              <div><dt className="font-semibold">How are views counted?</dt><dd>A view is your item being on someone&apos;s screen for at least a second, once per person per day. Your own visits don&apos;t count.</dd></div>
              <div><dt className="font-semibold">Does it renew?</dt><dd>Never. You pay once.</dd></div>
              <div><dt className="font-semibold">What if I remove the item?</dt><dd>The boost stops and we refund the unused whole days to your card.</dd></div>
              <div><dt className="font-semibold">Promoting a brand, venue or festival?</dt><dd>Use a <Link href="/advertise" className="font-semibold text-emerald-700 hover:underline">sponsored ad</Link> from £25.</dd></div>
            </dl>
          </section>
        </main>

        {/* RIGHT */}
        <aside className="col-span-12 lg:col-span-3 space-y-3 order-3">
          <div className={`${card} p-4 text-sm`} data-testid="running">
            <p className="font-bold flex items-center gap-1.5 text-gray-900 dark:text-white"><BarChart3 className="w-4 h-4 text-emerald-700" aria-hidden="true" />Running now</p>
            {!hub ? <div className="h-20 animate-pulse" /> : hub.running.length === 0 ? <p className="text-gray-500 mt-2 text-xs">Nothing running. Results appear here as soon as a boost starts.</p> : hub.running.map((b) => (
              <div key={b.id} className="mt-3 rounded-lg border border-gray-100 dark:border-zinc-800 p-3">
                <Link href={b.href} className="font-semibold text-gray-900 dark:text-white hover:underline block truncate">{b.title}</Link>
                <p className="text-xs text-gray-500">{PROMO_KINDS[b.kind].label} · ends {when(b.endsAt)}</p>
                <Stats r={b.result} />
              </div>
            ))}
          </div>
          {hub && hub.finished.length > 0 && (
            <div className={`${card} p-4 text-sm`} data-testid="finished">
              <p className="font-bold text-gray-900 dark:text-white">Finished</p>
              <ul className="mt-2 space-y-3">
                {hub.finished.map((b) => (
                  <li key={b.id} className="flex items-center gap-2">
                    <span className="flex-1 min-w-0">
                      <b className="block truncate text-gray-900 dark:text-white">{PROMO_KINDS[b.kind].label}: {b.title}</b>
                      <span className="block text-xs text-gray-500">
                        {PROMO_PLANS.find((p) => p.id === b.plan)?.label} · {n(b.result.views)} views · {b.result.followers} new followers
                        {b.refundedPence > 0 ? ` · ${pounds(b.refundedPence)} refunded` : ""}
                      </span>
                    </span>
                    {!b.gone && hub.items.some((i) => i.kind === b.kind && i.id === b.refId && !i.promotedUntil) && (
                      <button type="button" onClick={() => choose(b.kind, b.refId, b.plan)} className="rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 font-bold text-xs px-2 py-1 inline-flex items-center gap-1 shrink-0">
                        <RefreshCw className="w-3 h-3" aria-hidden="true" />Again
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Link href="/advertise" className={`${card} p-4 text-sm flex gap-3 hover:border-emerald-400`}>
            <span className="w-9 h-9 rounded-lg bg-zinc-900 text-white grid place-items-center shrink-0" aria-hidden="true"><Megaphone className="w-4 h-4" /></span>
            <span><b className="text-gray-900 dark:text-white">Brand, venue or festival?</b><span className="block text-gray-600 dark:text-gray-400">Sponsored ads from £25. <span className="font-bold text-emerald-700 dark:text-emerald-400">Advertise →</span></span></span>
          </Link>
        </aside>
      </div>
    </div>
  );
}

function Choice({ kind, title, sub, on, disabled, onPick }: { kind: PromoKind; title: string; sub: string; on: boolean; disabled?: boolean; onPick: () => void }) {
  const Icon = ICON[kind];
  return (
    <li>
      <button type="button" disabled={disabled} onClick={onPick} aria-pressed={on} className={`w-full text-left rounded-xl p-3 flex gap-3 items-center disabled:opacity-60 ${on ? "border-2 border-emerald-500 bg-emerald-50/50 dark:bg-emerald-900/20" : "border border-gray-200 dark:border-zinc-700 hover:border-emerald-400"}`}>
        <span className={`w-9 h-9 rounded-lg grid place-items-center shrink-0 ${kind === "live" ? "bg-red-100 text-red-600" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"}`} aria-hidden="true"><Icon className="w-5 h-5" /></span>
        <span className="flex-1 min-w-0"><b className="block truncate text-gray-900 dark:text-white">{title}</b><span className="block text-xs text-gray-600 dark:text-gray-400">{sub}</span></span>
        {on && <Check className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />}
      </button>
    </li>
  );
}

function Stats({ r }: { r: Result }) {
  const extra = r.extra && r.extra.value > 0 ? r.extra : null;
  return (
    <div className="mt-2 grid grid-cols-3 gap-1 text-center text-xs text-gray-600 dark:text-gray-400">
      <span><Eye className="w-3.5 h-3.5 mx-auto text-gray-500" aria-hidden="true" /><b className="block text-gray-900 dark:text-white">{n(r.views)}</b>views</span>
      <span><MousePointerClick className="w-3.5 h-3.5 mx-auto text-gray-500" aria-hidden="true" /><b className="block text-gray-900 dark:text-white">{n(r.clicks)}</b>clicks</span>
      <span><UserPlus className="w-3.5 h-3.5 mx-auto text-gray-500" aria-hidden="true" /><b className="block text-gray-900 dark:text-white">{extra ? n(extra.value) : `+${r.followers}`}</b>{extra ? extra.label : "followers"}</span>
    </div>
  );
}

function Report({ b, onAgain }: { b: Boost; onAgain: (plan: string) => void }) {
  const plan = PROMO_PLANS.find((p) => p.id === b.plan);
  const week = PROMO_PLANS.find((p) => p.id === "7d")!;
  const cells: [string, string, string | null][] = [
    [n(b.result.views), "views", null],
    [n(b.result.clicks), "clicks", null],
    [n(b.result.followers), "new followers", b.result.followersNote ?? (b.result.usualFollowers ? `usual ${b.result.usualFollowers}` : null)],
    ...(b.result.extra ? ([[n(b.result.extra.value), b.result.extra.label, null]] as [string, string, string | null][]) : []),
  ];
  return (
    <section className={`${card} p-5 text-sm border-emerald-300`} data-testid="report">
      <p className="text-xs font-bold uppercase text-emerald-700">Boost finished</p>
      <p className="text-lg font-bold text-gray-900 dark:text-white">{PROMO_KINDS[b.kind].label}: {b.title}</p>
      <p className="text-xs text-gray-500">{plan?.label}, {pounds(b.amountPence)} · {dayName(b.startsAt)} to {dayName(b.endsAt)}{b.refundedPence ? ` · ${pounds(b.refundedPence)} refunded` : ""}</p>
      <div className={`mt-3 grid gap-2 text-center ${cells.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
        {cells.map(([a, label, note]) => (
          <div key={label} className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-2"><b className="text-xl block text-gray-900 dark:text-white">{a}</b>{label}{note && <span className="block text-xs text-emerald-700 font-semibold">{note}</span>}</div>
        ))}
      </div>
      {!b.gone && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => onAgain(b.plan)} className="rounded-full bg-emerald-600 text-white font-bold px-4 py-2 text-xs">Boost again · {pounds(plan?.pence ?? b.amountPence)}</button>
          {b.plan !== "7d" && b.kind !== "live" && <button type="button" onClick={() => onAgain("7d")} className="rounded-full border border-gray-300 font-bold px-4 py-2 text-xs">Try 7 days · {pounds(week.pence)}</button>}
        </div>
      )}
    </section>
  );
}
