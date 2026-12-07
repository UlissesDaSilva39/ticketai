"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BadgeCheck, Check, Clock, Crown, Disc3, Headphones, Heart, Mic2, Newspaper, Radio, Rocket, ShieldCheck, ShoppingCart, Sparkles, Star, Users, Wallet, X } from "lucide-react";
import { REVIEWER_GENRES } from "@/lib/submissions/catalog";
import { BUNDLE_MIN, MAX_PER_PITCH, PRICE_MAX, PRICE_MIN, REVIEWER_KINDS, gbp, kindLabel, pricePitch } from "@/lib/promote/pitch";

type Reviewer = { id: string; name: string; username: string | null; avatar: string | null; kind: string; headline: string; genres: string[]; reach: number | null; linkUrl: string | null; pricePence: number; verified: boolean; featured: boolean; replyRate: number | null; avgDays: number | null; loveRate: number | null; answered: number };
type Totals = { count: number; replyRate: number | null; avgDays: number | null };
type Me = { userId: string; premium: boolean; tracks: { id: string; title: string; url: string }[]; pitches: { sent: number; replied: number; love: number }; reviewer: null | { headline: string; genres: string[]; kind: string; reach: number | null; link_url: string | null; price_pence: number; verified: boolean; verify_requested_at: string | null; active: boolean }; inbox: { waiting: number; earnedPence: number; replyRate: number | null } };
type M = { ok: boolean; text: string } | null;

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const label = "text-xs font-bold uppercase tracking-wider text-gray-500";
const input = "mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm";
const KIND_ICON: Record<string, typeof Users> = { curator: Disc3, a_and_r: Mic2, radio: Radio, press: Newspaper, promoter: Users, other: Users };
const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K` : String(n));
const GRADS = ["from-amber-400 to-rose-600", "from-sky-400 to-indigo-700", "from-emerald-400 to-emerald-800", "from-fuchsia-400 to-purple-800"];
const grad = (id: string) => GRADS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADS.length];
const post = (url: string, body: unknown, method = "POST") => fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);

function Msg({ m }: { m: M }) { return m ? <p role={m.ok ? "status" : "alert"} className={`mt-2 text-sm ${m.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600"}`}>{m.text}</p> : null; }

export default function PromoteHub() {
  const router = useRouter();
  const sp = useSearchParams();
  const [tab, setTab] = useState<"pitch" | "review">(sp.get("tab") === "review" ? "review" : "pitch");
  const [me, setMe] = useState<Me | null>(null);
  const [note, setNote] = useState<M>(null);
  const confirmed = useRef(false);
  const loadMe = useCallback(async () => {
    const r = await fetch("/api/pitch/me", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setMe(await r.json());
  }, []);
  useEffect(() => {
    const sid = sp.get("session_id");
    const t = setTimeout(async () => {
      if (sid && !confirmed.current) {
        confirmed.current = true;
        const r = await post("/api/pitch/confirm", { sessionId: sid });
        const j = r ? await r.json().catch(() => ({})) : {};
        setNote(j.paid ? { ok: true, text: "Your pitch is on its way. Each reviewer replies within 7 days, or that part is refunded." } : { ok: false, text: "We're still confirming your payment. Refresh in a minute." });
        router.replace("/promote");
      } else if (sp.get("cancelled")) setNote({ ok: false, text: "Payment cancelled. You haven't been charged." });
      await loadMe();
    }, 0);
    return () => clearTimeout(t);
  }, [loadMe, router, sp]);
  const tabBtn = (id: "pitch" | "review", text: string) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); router.replace(id === "review" ? "/promote?tab=review" : "/promote", { scroll: false }); }}
      className={`px-4 py-2 rounded-full text-sm font-bold ${tab === id ? "bg-emerald-700 text-white" : "bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-700 text-gray-800 dark:text-gray-200"}`}>{text}</button>
  );
  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-6 space-y-4">
      <div role="tablist" aria-label="Promote" className="flex flex-wrap gap-2">{tabBtn("pitch", "Get heard (artists)")}{tabBtn("review", "Get paid to review (curators, A&R, radio)")}</div>
      <Msg m={note} />
      {tab === "pitch" ? <PitchSide me={me} /> : <ReviewSide me={me} reload={loadMe} />}
    </div>
  );
}

function PitchSide({ me }: { me: Me | null }) {
  const [kind, setKind] = useState("");
  const [genre, setGenre] = useState("");
  const [sort, setSort] = useState("best");
  const [data, setData] = useState<{ key: string; reviewers: Reviewer[]; totals: Totals } | null>(null);
  const [picked, setPicked] = useState<Reviewer[]>([]);
  const [trackId, setTrackId] = useState("");
  const [link, setLink] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<M>(null);
  const key = `${kind}|${genre}|${sort}`;
  useEffect(() => {
    let live = true;
    const q = new URLSearchParams({ ...(kind ? { kind } : {}), ...(genre ? { genre } : {}), sort });
    fetch(`/api/pitch/reviewers?${q}`, { cache: "no-store" }).then((r) => r.json()).then((j) => live && setData({ key, reviewers: j.reviewers ?? [], totals: j.totals ?? { count: 0, replyRate: null, avgDays: null } })).catch(() => live && setData({ key, reviewers: [], totals: { count: 0, replyRate: null, avgDays: null } }));
    return () => { live = false; };
  }, [kind, genre, sort, key]);
  const list = data && data.key === key ? data.reviewers : null;
  const totals = data?.totals;
  const price = useMemo(() => pricePitch(picked.map((r) => r.pricePence), !!me?.premium), [picked, me?.premium]);
  const track = me?.tracks.find((t) => t.id === trackId);
  const toggle = (r: Reviewer) => setPicked((p) => (p.some((x) => x.id === r.id) ? p.filter((x) => x.id !== r.id) : p.length >= MAX_PER_PITCH ? p : [...p, r]));
  async function pitch() {
    setBusy(true); setMsg(null);
    const r = await post("/api/pitch/checkout", { reviewerIds: picked.map((x) => x.id), trackUrl: track ? track.url : link.trim(), title: (title.trim() || track?.title) ?? "", message });
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && j.url) { window.location.href = j.url; return; }
    setBusy(false);
    if (Array.isArray(j.waiting)) setPicked((p) => p.filter((x) => !j.waiting.includes(x.id)));
    setMsg({ ok: false, text: j.error || "Couldn't start your pitch." });
  }
  const chip = (id: string, text: string, Icon?: typeof Users) => <button key={id || "all"} type="button" onClick={() => setKind(id)} aria-pressed={kind === id} className={`rounded-full px-3 py-1.5 text-sm font-bold border inline-flex items-center gap-1 ${kind === id ? "bg-emerald-700 border-emerald-700 text-white" : "border-gray-300 dark:border-zinc-700 text-gray-800 dark:text-gray-200"}`}>{Icon && <Icon className="w-4 h-4" aria-hidden="true" />}{text}</button>;
  return (
    <div className="grid grid-cols-12 gap-6">
      <main className="col-span-12 lg:col-span-8 space-y-4 min-w-0">
        <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="pitch-hero">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Promote your music</p>
          <h1 className="text-2xl font-bold mt-1">Get your track heard by curators, A&amp;Rs and radio.</h1>
          <p className="text-emerald-50/90 mt-2 text-sm">Every pitch gets a real reply within 7 days, or your money back. No subscription.</p>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center" data-testid="pitch-totals">
            {[[totals ? String(totals.count) : "–", "reviewers"], [totals?.replyRate != null ? `${totals.replyRate}%` : "New", "reply rate"], [totals?.avgDays != null ? `${totals.avgDays} days` : "Up to 7 days", "average reply"], ["£0", "if no reply"]].map(([v, l]) => <div key={l} className="rounded-lg bg-white/10 py-2"><b className="block text-lg">{v}</b><span className="text-[11px]">{l}</span></div>)}
          </div>
        </section>
        <section className={`${card} p-4`}>
          <div className="flex flex-wrap gap-2">
            {chip("", "All", Users)}{REVIEWER_KINDS.slice(0, 4).map((k) => chip(k.id, k.plural, KIND_ICON[k.id]))}
            <label className="sr-only" htmlFor="pitch-genre">Genre</label>
            <select id="pitch-genre" value={genre} onChange={(e) => setGenre(e.target.value)} className="rounded-full px-3 py-1.5 text-sm font-bold border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"><option value="">All genres</option>{REVIEWER_GENRES.map((g) => <option key={g} value={g}>{g}</option>)}</select>
            <label className="sr-only" htmlFor="pitch-sort">Sort</label>
            <select id="pitch-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-full px-3 py-1.5 text-sm font-bold border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"><option value="best">Best reply rate</option><option value="price">Lowest price</option><option value="reach">Biggest reach</option></select>
          </div>
        </section>
        <section className={`${card} overflow-hidden`} data-testid="reviewer-list">
          {list === null ? <div className="h-40 animate-pulse bg-gray-50 dark:bg-zinc-800" /> : list.length === 0 ? (
            <div className="p-6 text-center"><p className="font-semibold text-gray-900 dark:text-white">No reviewers here yet</p><p className="text-sm text-gray-500">Try another filter, or invite curators you know to join GRID and get paid to review.</p></div>
          ) : list.map((r) => {
            const on = picked.some((x) => x.id === r.id);
            const Icon = KIND_ICON[r.kind] ?? Users;
            return (
              <div key={r.id} className={`p-4 border-b border-gray-100 dark:border-zinc-800 last:border-0 flex gap-3 ${r.featured ? "bg-amber-50/60 dark:bg-amber-900/10" : ""}`} data-testid="reviewer-row">
                {r.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.avatar} alt="" className="w-14 h-14 rounded-full object-cover shrink-0" />
                ) : <span className={`w-14 h-14 rounded-full bg-gradient-to-br ${grad(r.id)} shrink-0 grid place-items-center text-white font-bold`}>{r.name.slice(0, 1).toUpperCase()}</span>}
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-gray-900 dark:text-white flex flex-wrap items-center gap-1.5">
                    {r.username ? <Link href={`/u/${r.username}`} className="hover:underline">{r.name}</Link> : r.name}
                    {r.verified && <BadgeCheck className="w-4 h-4 text-emerald-600" aria-label="Verified by GRID" />}
                    <span className="text-[10px] font-bold rounded bg-gray-100 dark:bg-zinc-800 px-1.5 py-0.5 inline-flex items-center gap-1"><Icon className="w-3 h-3" aria-hidden="true" />{kindLabel(r.kind)}</span>
                    {r.featured && <span className="text-[10px] font-bold rounded bg-amber-200 text-amber-900 px-1.5 py-0.5">FEATURED</span>}
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">{[r.headline, r.reach ? `${compact(r.reach)} followers` : null, r.genres.join(", ")].filter(Boolean).join(" · ")}</p>
                  <p className="mt-1 text-xs text-gray-500 flex flex-wrap gap-3">
                    {r.replyRate != null ? <span className="text-emerald-700 dark:text-emerald-400 font-bold">{r.replyRate}% reply</span> : <span className="text-emerald-700 font-bold">New reviewer</span>}
                    {r.avgDays != null && <span><Clock className="w-3 h-3 inline" aria-hidden="true" /> ~{r.avgDays} days</span>}
                    {r.loveRate != null && r.answered >= 3 && <span><Heart className="w-3 h-3 inline text-rose-500" aria-hidden="true" /> {r.loveRate}% Love it</span>}
                    {r.linkUrl && <a href={r.linkUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline">Playlist / station ↗</a>}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <b className="block text-lg text-gray-900 dark:text-white">{gbp(r.pricePence)}</b>
                  <button type="button" onClick={() => toggle(r)} aria-pressed={on} className={`mt-1 rounded-full px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1 ${on ? "bg-emerald-600 text-white" : "border border-emerald-600 text-emerald-700 dark:text-emerald-400"}`} data-testid="add-reviewer">{on ? <><Check className="w-3.5 h-3.5" aria-hidden="true" />Added</> : "+ Add to pitch"}</button>
                </div>
              </div>
            );
          })}
        </section>
      </main>
      <aside className="col-span-12 lg:col-span-4 space-y-4">
        <section className={`${card} p-5 border-emerald-300`} data-testid="pitch-cart">
          <p className={label}>Your pitch</p>
          <label className="mt-2 block text-sm font-semibold">Track
            <select value={trackId} onChange={(e) => setTrackId(e.target.value)} className={input} data-testid="pitch-track"><option value="">Paste a link instead…</option>{(me?.tracks ?? []).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
          </label>
          {!trackId && <label className="mt-2 block text-sm font-semibold">Link (Spotify, SoundCloud, YouTube…)<input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" className={input} data-testid="pitch-link" /></label>}
          {!trackId && <label className="mt-2 block text-sm font-semibold">Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={input} data-testid="pitch-title" /></label>}
          <label className="mt-2 block text-sm font-semibold">Note to the reviewers<textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} rows={3} placeholder="Who you are, what the track is, what you're hoping for" className={input} data-testid="pitch-message" /></label>
          {picked.length === 0 ? <p className="mt-3 text-sm text-gray-500">Add reviewers from the list.</p> : (
            <ul className="mt-3 text-sm space-y-1.5">{picked.map((r, i) => <li key={r.id} className="flex items-center justify-between gap-2"><span className="truncate">{r.name}</span><span className="flex items-center gap-2"><b>{gbp(price.items[i]?.pay ?? r.pricePence)}</b><button type="button" onClick={() => toggle(r)} aria-label={`Remove ${r.name}`}><X className="w-3.5 h-3.5" aria-hidden="true" /></button></span></li>)}</ul>
          )}
          {picked.length > 0 && picked.length < BUNDLE_MIN && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400 font-bold">Add {BUNDLE_MIN - picked.length} more for 10% off the pitch</p>}
          {price.notes.length > 0 && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400 font-bold">{price.notes.join(" · ")}: you save {gbp(price.saved)}</p>}
          <div className="mt-2 border-t border-gray-100 dark:border-zinc-800 pt-2 flex justify-between font-bold text-gray-900 dark:text-white"><span>Total</span><span data-testid="pitch-total">{gbp(price.total)}</span></div>
          <Msg m={msg} />
          <button type="button" disabled={busy || picked.length === 0 || message.trim().length < 10 || (!trackId && (!link.trim() || !title.trim()))} onClick={pitch} className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 inline-flex items-center justify-center gap-1 disabled:opacity-50" data-testid="pitch-go"><ShoppingCart className="w-4 h-4" aria-hidden="true" />{busy ? "Opening checkout…" : picked.length ? `Pitch to ${picked.length} reviewer${picked.length === 1 ? "" : "s"} · ${gbp(price.total)}` : "Pitch"}</button>
          <p className="mt-2 text-xs text-gray-500 flex items-center gap-1"><ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />Reply in 7 days or a full refund, per reviewer</p>
          {!me?.premium && <p className="mt-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 p-2 text-xs text-amber-900 dark:text-amber-200"><Crown className="w-3.5 h-3.5 inline" aria-hidden="true" /> <b>Premium members save 20%</b> on every pitch. <Link href="/pro" className="underline font-bold">See plans</Link></p>}
        </section>
        <section className={`${card} p-5`} data-testid="my-pitches">
          <p className={label}>Your pitches</p>
          <p className="mt-2 text-sm flex justify-between"><span>Sent</span><b>{me?.pitches.sent ?? 0}</b></p>
          <p className="text-sm flex justify-between"><span>Replied</span><b>{me?.pitches.replied ?? 0}</b></p>
          <p className="text-sm flex justify-between"><span className="text-rose-600 font-bold">Love it</span><b>{me?.pitches.love ?? 0}</b></p>
          <Link href="/submit?tab=sent" className="mt-2 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See replies</Link>
        </section>
        <section className={`${card} p-5`}>
          <p className={label}>More reach</p>
          <p className="mt-2 text-sm text-gray-700 dark:text-gray-300"><Rocket className="w-4 h-4 inline text-emerald-600" aria-hidden="true" /> <b>Boost your track</b> to the top of everyone&apos;s feed while reviewers listen.</p>
          <Link href="/boost" className="mt-2 inline-block text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Boost a post</Link>
        </section>
      </aside>
    </div>
  );
}

function ReviewSide({ me, reload }: { me: Me | null; reload: () => Promise<void> }) {
  const r = me?.reviewer ?? null;
  const [f, setF] = useState({ kind: "curator", headline: "", link: "", reach: "", price: "3", genres: [] as string[] });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<M>(null);
  const [vMsg, setVMsg] = useState<M>(null);
  const [boostErr, setBoostErr] = useState("");
  const loaded = useRef(false);
  useEffect(() => {
    if (!r || loaded.current) return;
    loaded.current = true;
    const t = setTimeout(() => setF({ kind: r.kind ?? "curator", headline: r.headline ?? "", link: r.link_url ?? "", reach: r.reach != null ? String(r.reach) : "", price: ((r.price_pence ?? 199) / 100).toFixed(2), genres: r.genres ?? [] }), 0);
    return () => clearTimeout(t);
  }, [r]);
  const pence = Math.round(Number(f.price) * 100);
  async function save(active = true) {
    setBusy(true); setMsg(null);
    const res = await post("/api/pitch/reviewer", { kind: f.kind, headline: f.headline, genres: f.genres, linkUrl: f.link.trim() || null, reach: f.reach.trim() === "" ? null : Number(f.reach), pricePence: pence, active }, "PUT");
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) return setMsg({ ok: false, text: j.error || "Couldn't save." });
    setMsg({ ok: true, text: !active ? "Paused. Artists can't pitch to you until you turn it back on." : r ? (j.unverified ? "Saved. You changed your link, so ask us to verify you again." : "Saved.") : "You're live! Artists can now pitch tracks to you." });
    await reload();
  }
  async function verify() {
    setVMsg(null);
    const res = await post("/api/pitch/reviewer/verify", {});
    const j = res ? await res.json().catch(() => ({})) : {};
    setVMsg(res?.ok ? { ok: true, text: "Thanks! We'll check your link and add the badge, usually within 2 working days." } : { ok: false, text: j.error || "Couldn't send." });
    await reload();
  }
  async function feature() {
    setBoostErr("");
    const res = await post("/api/promote/checkout", { kind: "profile", refId: me?.userId, plan: "7d", returnTo: "/promote?tab=review" });
    const j = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok && j.url) { window.location.href = j.url; return; }
    setBoostErr(j.error || "Featuring isn't available right now.");
  }
  return (
    <div className="grid grid-cols-12 gap-6">
      <main className="col-span-12 lg:col-span-8 space-y-4 min-w-0">
        <section className="rounded-2xl bg-gradient-to-br from-zinc-900 to-emerald-900 text-white p-6" data-testid="review-hero">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">For curators, A&amp;Rs, radio and press</p>
          <h1 className="text-2xl font-bold mt-1">Get paid to discover new music.</h1>
          <p className="text-emerald-50/90 mt-2 text-sm">Artists send you tracks in your genres. Reply with a short verdict and you keep 50% of every pitch. Set your own price.</p>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">{[["50%", "of every pitch"], [`${gbp(PRICE_MIN)}–${gbp(PRICE_MAX)}`, "you set the price"], ["7 days", "to reply"]].map(([v, l]) => <div key={l} className="rounded-lg bg-white/10 py-2"><b className="block text-lg">{v}</b><span className="text-[11px]">{l}</span></div>)}</div>
        </section>
        <section className={`${card} p-5`} data-testid="reviewer-form">
          <h2 className="font-bold text-gray-900 dark:text-white">{r ? "Your reviewer profile" : "Set up your reviewer profile"}{r?.verified && <BadgeCheck className="w-5 h-5 text-emerald-600 inline ml-1" aria-label="Verified" />}</h2>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label className="font-semibold">I am a…<select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={input} data-testid="rev-kind">{REVIEWER_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
            <label className="font-semibold">Price per pitch (£)<input inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} className={input} data-testid="rev-price" /><span className="text-xs font-normal text-gray-500">{pence >= PRICE_MIN && pence <= PRICE_MAX ? `You get ${gbp(Math.floor(pence / 2))} per reply` : `${gbp(PRICE_MIN)} to ${gbp(PRICE_MAX)}`}</span></label>
            <label className="font-semibold sm:col-span-2">Headline<input value={f.headline} onChange={(e) => setF({ ...f, headline: e.target.value })} maxLength={120} placeholder={'e.g. Curator of "Lagos to London", 18K followers'} className={input} data-testid="rev-headline" /></label>
            <label className="font-semibold">Playlist / station / site link<input value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://open.spotify.com/playlist/…" className={input} data-testid="rev-link" /></label>
            <label className="font-semibold">Followers or listeners<input inputMode="numeric" value={f.reach} onChange={(e) => setF({ ...f, reach: e.target.value.replace(/[^\d]/g, "") })} className={input} /></label>
          </div>
          <p className="mt-3 text-sm font-semibold">Genres</p>
          <div className="mt-1 flex flex-wrap gap-1.5">{REVIEWER_GENRES.map((g) => { const on = f.genres.includes(g); return <button key={g} type="button" aria-pressed={on} onClick={() => setF({ ...f, genres: on ? f.genres.filter((x) => x !== g) : f.genres.length >= 6 ? f.genres : [...f.genres, g] })} className={`rounded-full text-xs font-bold px-2.5 py-1 border ${on ? "bg-emerald-50 border-emerald-500 text-emerald-800" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{g}</button>; })}</div>
          <Msg m={msg} />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => save(true)} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 text-sm inline-flex items-center gap-1 disabled:opacity-60" data-testid="rev-save"><Headphones className="w-4 h-4" aria-hidden="true" />{r ? (r.active ? "Save" : "Save and turn on") : "Start receiving tracks"}</button>
            {r?.active && <button type="button" disabled={busy} onClick={() => save(false)} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-4 py-2 text-sm">Pause pitches</button>}
          </div>
          {r && !r.verified && (
            <div className="mt-3 text-xs text-gray-600 dark:text-gray-400">
              {r.verify_requested_at ? <p><BadgeCheck className="w-3.5 h-3.5 inline text-emerald-600" aria-hidden="true" /> Verification requested. We&apos;ll check your link soon.</p>
                : <p><BadgeCheck className="w-3.5 h-3.5 inline text-emerald-600" aria-hidden="true" /> Get the <b>Verified</b> badge: we check your playlist or station is real. Verified reviewers rank higher. <button type="button" onClick={verify} className="font-bold text-emerald-700 underline" data-testid="rev-verify">Ask to be verified</button></p>}
              <Msg m={vMsg} />
            </div>
          )}
        </section>
      </main>
      <aside className="col-span-12 lg:col-span-4 space-y-4">
        {r && (
          <section className={`${card} p-5`} data-testid="reviewer-inbox">
            <p className={label}>Your reviewer inbox</p>
            <div className="mt-2 grid grid-cols-3 text-center">
              <div><b className="block text-xl text-gray-900 dark:text-white">{me?.inbox.waiting ?? 0}</b><span className="text-xs text-gray-500">waiting</span></div>
              <div><b className="block text-xl text-gray-900 dark:text-white">{gbp(me?.inbox.earnedPence ?? 0)}</b><span className="text-xs text-gray-500">earned</span></div>
              <div><b className="block text-xl text-gray-900 dark:text-white">{me?.inbox.replyRate != null ? `${me.inbox.replyRate}%` : "–"}</b><span className="text-xs text-gray-500">reply rate</span></div>
            </div>
            <Link href="/submit/inbox" className="mt-3 w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 inline-flex justify-center text-sm">Listen and reply</Link>
          </section>
        )}
        <section className={`${card} p-5`}>
          <p className={label}>Find music for your playlist</p>
          <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">New tracks on GRID picked for you, plus tracks you can license for your projects.</p>
          <div className="mt-3 flex flex-wrap gap-2"><Link href="/juke" className="rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 font-bold px-4 py-2 text-sm inline-flex items-center gap-1"><Sparkles className="w-4 h-4" aria-hidden="true" />Discover tracks</Link><Link href="/licensing" className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-4 py-2 text-sm">Licensing</Link></div>
        </section>
        <section className={`${card} p-5`}>
          <p className={label}>Get more pitches</p>
          <p className="mt-2 text-sm text-gray-700 dark:text-gray-300"><Star className="w-4 h-4 inline text-emerald-600" aria-hidden="true" /> <b>Feature your profile</b> at the top of the reviewer list (and across GRID) for 7 days.</p>
          <button type="button" onClick={feature} className="mt-3 rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 font-bold px-4 py-2 text-sm inline-flex items-center gap-1" data-testid="rev-feature"><Star className="w-4 h-4" aria-hidden="true" />Feature me · £12.99</button>
          {boostErr && <p role="alert" className="mt-1 text-xs text-red-600">{boostErr}</p>}
          <p className="mt-3 text-sm text-gray-700 dark:text-gray-300"><Wallet className="w-4 h-4 inline text-emerald-600" aria-hidden="true" /> Earnings go to your GRID balance. <Link href="/earnings" className="font-bold underline">Withdraw</Link> any time.</p>
        </section>
      </aside>
    </div>
  );
}
