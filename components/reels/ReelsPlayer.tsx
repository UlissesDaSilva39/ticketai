"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, ChevronDown, ChevronUp, Clapperboard, Heart, Loader2, MessageCircle, Music2, Pause, Play, Plus, Rocket, Send, ShoppingBag, Sparkles, Users, Volume2, VolumeX, X } from "lucide-react";
import TipButton from "@/components/coins/TipButton";
import { ShopCard } from "@/components/home/HomeFeed";
import { gbp } from "@/lib/posts/shop";
import { shortCount, type Reel, type ReelTab } from "@/lib/reels/core";
import PromoSeen from "@/components/promote/PromoSeen";

const TABS: { id: ReelTab; label: string; Icon: typeof Play }[] = [
  { id: "foryou", label: "For you", Icon: Play },
  { id: "following", label: "Following", Icon: Users },
  { id: "shop", label: "Shop reels", Icon: ShoppingBag },
];

const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "G";
const priceOf = (r: Reel) => (r.item ? (r.item.free ? "Free" : r.item.pricePence !== null ? `${r.item.priceFrom ? "From " : ""}${gbp(r.item.pricePence)}` : null) : null);

export default function ReelsPlayer({ initialTab, start, signedIn }: { initialTab: ReelTab; start: string | null; signedIn: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<ReelTab>(initialTab);
  const [reels, setReels] = useState<Reel[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [sheet, setSheet] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [more, setMore] = useState<{ id: string; videoUrl: string; views: number }[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const seen = useRef(new Set<string>());
  const loadingMore = useRef(false);

  const load = useCallback(async (t: ReelTab, offset: number, first: string | null) => {
    const qs = new URLSearchParams({ tab: t, offset: String(offset) });
    if (first) qs.set("r", first);
    const r = await fetch(`/api/reels?${qs}`, { credentials: "include" }).catch(() => null);
    const d = await r?.json().catch(() => null);
    return { reels: (d?.reels ?? []) as Reel[], hasMore: !!d?.hasMore };
  }, []);

  // First page whenever the tab changes.
  useEffect(() => {
    let live = true;
    load(tab, 0, tab === initialTab ? start : null).then((d) => {
      if (!live) return;
      setReels(d.reels);
      setHasMore(d.hasMore);
      setActive(0);
      setLoading(false);
      scroller.current?.scrollTo({ top: 0 });
    });
    return () => { live = false; };
  }, [tab, initialTab, start, load]);

  function pickTab(t: ReelTab) {
    if (t === tab) return;
    if (t === "following" && !signedIn) return router.push("/login?redirect=/reels");
    setLoading(true);
    setTab(t);
    router.replace(t === "foryou" ? "/reels" : `/reels?tab=${t}`, { scroll: false });
  }

  // Which reel is on screen (the one that fills most of the player).
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting && e.intersectionRatio >= 0.6) setActive(Number((e.target as HTMLElement).dataset.idx));
    }, { root, threshold: [0.6] });
    root.querySelectorAll("[data-idx]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [reels]);

  const current = reels[active] ?? null;

  // Count a view after 2 seconds on screen (once per visit; the server counts once a day).
  useEffect(() => {
    if (!current || seen.current.has(current.id)) return;
    const id = current.id;
    const t = setTimeout(async () => {
      seen.current.add(id);
      const r = await fetch(`/api/reels/${id}/view`, { method: "POST", credentials: "include" }).catch(() => null);
      const d = await r?.json().catch(() => null);
      if (typeof d?.views === "number") setReels((xs) => xs.map((x) => (x.id === id ? { ...x, views: d.views } : x)));
    }, 2000);
    return () => clearTimeout(t);
  }, [current]);

  // Load the next page near the end.
  useEffect(() => {
    if (!hasMore || loadingMore.current || active < reels.length - 3) return;
    loadingMore.current = true;
    load(tab, reels.length, null).then((d) => {
      setReels((xs) => [...xs, ...d.reels.filter((n) => !xs.some((x) => x.id === n.id))]);
      setHasMore(d.hasMore);
      loadingMore.current = false;
    });
  }, [active, hasMore, reels.length, tab, load]);

  // "More from" the creator on screen (side panel).
  const authorId = current?.author.id;
  const currentId = current?.id;
  useEffect(() => {
    if (!authorId || !currentId) return;
    let live = true;
    fetch(`/api/reels?more=${authorId}&except=${currentId}`).then((r) => r.json()).then((d) => { if (live) setMore(d.reels ?? []); }).catch(() => {});
    return () => { live = false; };
  }, [authorId, currentId]);

  function go(step: 1 | -1) {
    const root = scroller.current;
    if (!root) return;
    root.scrollBy({ top: step * root.clientHeight, behavior: "smooth" });
  }

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  function patch(id: string, p: Partial<Reel>) {
    setReels((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));
  }

  async function like(r: Reel) {
    if (!signedIn) return router.push(`/login?redirect=${encodeURIComponent(`/reels?r=${r.id}`)}`);
    patch(r.id, { liked: !r.liked, likes: Math.max(0, r.likes + (r.liked ? -1 : 1)) });
    const res = await fetch("/api/posts/like", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ postId: r.id }) }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (res?.ok && typeof d?.liked === "boolean") patch(r.id, { liked: d.liked, likes: d.likeCount ?? r.likes });
    else { patch(r.id, { liked: r.liked, likes: r.likes }); flash(d?.error || "Couldn't like that. Try again."); }
  }

  async function save(r: Reel) {
    if (!signedIn) return router.push(`/login?redirect=${encodeURIComponent(`/reels?r=${r.id}`)}`);
    patch(r.id, { saved: !r.saved });
    const res = await fetch(`/api/posts/${r.id}/save`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ saved: !r.saved }) }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (!res?.ok) { patch(r.id, { saved: r.saved }); flash(d?.error || "Couldn't save. Try again."); }
    else flash(d?.saved ? "Saved. Find it in your saved posts." : "Removed from saved.");
  }

  async function follow(r: Reel) {
    if (!signedIn) return router.push(`/login?redirect=${encodeURIComponent(`/reels?r=${r.id}`)}`);
    const next = !r.author.following;
    setReels((xs) => xs.map((x) => (x.author.id === r.author.id ? { ...x, author: { ...x.author, following: next } } : x)));
    const res = await fetch("/api/follows/toggle", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ targetType: "user", targetId: r.author.id, following: next }) }).catch(() => null);
    if (!res?.ok) {
      setReels((xs) => xs.map((x) => (x.author.id === r.author.id ? { ...x, author: { ...x.author, following: !next } } : x)));
      flash("Couldn't follow. Try again.");
    }
  }

  async function share(r: Reel) {
    const link = `${window.location.origin}/reels?r=${r.id}`;
    try {
      if (navigator.share) await navigator.share({ title: `${r.author.name} on GRID`, url: link });
      else { await navigator.clipboard.writeText(link); flash("Link copied."); }
    } catch { /* cancelled */ }
  }

  const sheetReel = reels.find((r) => r.id === sheet) ?? null;

  return (
    <div className="bg-[#f4f2ee] dark:bg-zinc-950 min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1400px] px-0 sm:px-6 py-0 sm:py-6 grid grid-cols-12 gap-6">
        {/* Left: Reels menu */}
        <aside className="hidden lg:block col-span-3">
          <nav aria-label="Reels" className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-3">
            <p className="px-3 pb-2 font-bold text-gray-900 dark:text-white text-lg">Reels</p>
            {TABS.map(({ id, label, Icon }) => (
              <button key={id} type="button" onClick={() => pickTab(id)} aria-current={tab === id ? "page" : undefined}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold ${tab === id ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800"}`}>
                <Icon className="w-5 h-5" aria-hidden="true" />{label}
              </button>
            ))}
            <Link href="/reels/new" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800"><Plus className="w-5 h-5" aria-hidden="true" />Create a reel</Link>
          </nav>
          <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-900/20 p-4 text-sm text-emerald-900 dark:text-emerald-200">
            <Sparkles className="w-4 h-4 inline" aria-hidden="true" /> <b>Sell from your reels.</b> Tag a beat, merch, a service or tickets and people buy straight from the video.
            <Link href="/reels/new" className="mt-2 block font-bold underline">Create a reel</Link>
          </div>
        </aside>

        {/* Centre: the player */}
        <main className="col-span-12 lg:col-span-6 flex flex-col items-center">
          <div className="lg:hidden w-full flex items-center gap-2 overflow-x-auto px-3 py-2 bg-black">
            {TABS.map(({ id, label }) => (
              <button key={id} type="button" onClick={() => pickTab(id)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${tab === id ? "bg-white text-gray-900" : "bg-white/15 text-white"}`}>{label}</button>
            ))}
            <Link href="/reels/new" className="ml-auto shrink-0 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" aria-hidden="true" />Create</Link>
          </div>
          <div className="flex items-start gap-3 w-full justify-center">
            <div className="relative h-[calc(100dvh-56px-44px)] lg:h-[min(760px,calc(100vh-120px))] w-full sm:w-[428px] sm:rounded-2xl overflow-hidden bg-black shadow-xl">
            <div ref={scroller} data-testid="reels-scroller" className="h-full w-full overflow-y-auto snap-y snap-mandatory [scrollbar-width:none]">
              {loading ? (
                <div className="h-full grid place-items-center text-white/80"><Loader2 className="w-8 h-8 animate-spin" aria-label="Loading reels" /></div>
              ) : !reels.length ? (
                <Empty tab={tab} />
              ) : reels.map((r, i) => (
                <ReelCard key={r.id} r={r} idx={i} active={i === active} near={Math.abs(i - active) <= 1} muted={muted} setMuted={setMuted}
                  onLike={() => like(r)} onSave={() => save(r)} onFollow={() => follow(r)} onShare={() => share(r)} onShop={() => setSheet(r.id)} />
              ))}
            </div>
              {sheetReel && (
                <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/30" onClick={(e) => { if (e.target === e.currentTarget) setSheet(null); }}>
                  <div className="rounded-t-2xl bg-white dark:bg-zinc-900 p-4 shadow-2xl max-h-[80%] overflow-y-auto" role="dialog" aria-label="Shop this reel">
                    <div className="mx-auto h-1 w-10 rounded-full bg-gray-300 dark:bg-zinc-700" />
                    <div className="mt-3 flex items-start justify-between">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Shop this reel</p>
                      <button type="button" onClick={() => setSheet(null)} aria-label="Close"><X className="w-5 h-5 text-gray-400" /></button>
                    </div>
                    <ShopCard item={sheetReel.item} isMine={sheetReel.author.isMe} signedIn={signedIn} back={`/reels?r=${sheetReel.id}`} />
                    <p className="mt-2 text-center text-[11px] text-gray-500">The video keeps playing while you shop.</p>
                  </div>
                </div>
              )}
            </div>
            <div className="hidden sm:flex flex-col gap-3 self-center">
              <button type="button" onClick={() => go(-1)} disabled={active === 0} aria-label="Previous reel" className="grid h-11 w-11 place-items-center rounded-full bg-white dark:bg-zinc-900 shadow border border-gray-200 dark:border-zinc-800 disabled:opacity-40"><ChevronUp className="w-5 h-5" /></button>
              <button type="button" onClick={() => go(1)} disabled={active >= reels.length - 1} aria-label="Next reel" className="grid h-11 w-11 place-items-center rounded-full bg-white dark:bg-zinc-900 shadow border border-gray-200 dark:border-zinc-800 disabled:opacity-40"><ChevronDown className="w-5 h-5" /></button>
            </div>
          </div>
          {toast && <p role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full bg-gray-900 text-white text-sm font-semibold px-4 py-2 shadow-lg">{toast}</p>}
        </main>

        {/* Right: shop + more from the creator */}
        <aside className="hidden lg:block col-span-3 space-y-4">
          {current?.item && (
            <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Shop this reel</p>
              <ShopCard item={current.item} isMine={current.author.isMe} signedIn={signedIn} back={`/reels?r=${current.id}`} />
            </section>
          )}
          {current && (
            <section className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500">More from {current.author.name.split(" ")[0]}</p>
              {more.length ? (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {more.map((m) => (
                    <Link key={m.id} href={`/reels?r=${m.id}`} aria-label="Watch this reel" className="relative aspect-[9/16] rounded-lg overflow-hidden bg-black">
                      <video src={`${m.videoUrl}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      <span className="absolute bottom-1 left-1 text-[10px] font-bold text-white flex items-center gap-0.5 drop-shadow"><Play className="w-3 h-3 fill-white" aria-hidden="true" />{shortCount(m.views)}</span>
                    </Link>
                  ))}
                </div>
              ) : <p className="mt-2 text-sm text-gray-500">No other reels yet.</p>}
              {current.author.username && <Link href={`/u/${current.author.username}`} className="mt-3 inline-block text-xs font-bold text-emerald-700 dark:text-emerald-400">View profile</Link>}
            </section>
          )}
          <section className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-4 text-sm text-amber-900 dark:text-amber-200">
            <p className="font-bold flex items-center gap-1.5"><Rocket className="w-4 h-4" aria-hidden="true" />Get more views</p>
            <p className="mt-1 text-xs">Boost a reel to the top of For you for 24 hours from £2.99.</p>
            <Link href="/reels/new" className="mt-2 inline-block text-xs font-bold underline">Post a reel</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Empty({ tab }: { tab: ReelTab }) {
  const text = tab === "following" ? "No reels from people you follow yet." : tab === "shop" ? "No shoppable reels yet." : "No reels yet.";
  return (
    <div className="h-full grid place-items-center p-8 text-center text-white">
      <div>
        <Clapperboard className="w-10 h-10 mx-auto text-emerald-400" aria-hidden="true" />
        <p className="mt-3 font-bold">{text}</p>
        <p className="mt-1 text-sm text-white/70">Be the first: post a short video and tag something you sell.</p>
        <Link href="/reels/new" className="mt-4 inline-flex rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold">Create a reel</Link>
      </div>
    </div>
  );
}

function ReelCard({ r, idx, active, near, muted, setMuted, onLike, onSave, onFollow, onShare, onShop }: {
  r: Reel; idx: number; active: boolean; near: boolean; muted: boolean; setMuted: (m: boolean) => void;
  onLike: () => void; onSave: () => void; onFollow: () => void; onShare: () => void; onShop: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active) { v.play().catch(() => {}); } else { v.pause(); v.currentTime = 0; }
  }, [active]);
  function toggle() {
    const v = video.current;
    if (!v) return;
    if (v.paused) { v.play().catch(() => {}); setPaused(false); } else { v.pause(); setPaused(true); }
  }
  const price = priceOf(r);
  const act = "flex flex-col items-center gap-1 text-white text-[11px] font-bold";
  const circle = "grid h-11 w-11 place-items-center rounded-full bg-black/40";
  return (
    <section data-idx={idx} data-testid="reel" aria-label={`Reel by ${r.author.name}`} className="relative h-full w-full snap-start snap-always overflow-hidden bg-black">
      <video ref={video} src={near ? r.videoUrl : undefined} loop muted={muted} playsInline preload={near ? "auto" : "none"} onClick={toggle}
        className="absolute inset-0 h-full w-full object-cover" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/80" />
      {paused && <span className="pointer-events-none absolute inset-0 grid place-items-center"><span className="grid h-16 w-16 place-items-center rounded-full bg-black/40 text-white"><Pause className="w-8 h-8" aria-hidden="true" /></span></span>}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-white">
        <span className="flex items-center gap-2">
          <span className="text-xs font-bold bg-black/40 rounded-full px-2.5 py-1">Reels</span>
          {r.boosted && <><span className="text-[11px] font-bold bg-amber-400 text-gray-900 rounded-full px-2 py-0.5">Promoted</span><PromoSeen kind="post" id={r.id} /></>}
          <span className="text-[11px] font-bold bg-black/40 rounded-full px-2 py-0.5 flex items-center gap-1" data-testid="reel-views"><Play className="w-3 h-3 fill-white" aria-hidden="true" />{shortCount(r.views)} views</span>
        </span>
        <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? "Turn sound on" : "Turn sound off"} className="grid h-9 w-9 place-items-center rounded-full bg-black/40">
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      <div className={`absolute right-3 ${r.item ? "bottom-40 sm:bottom-28" : "bottom-24 sm:bottom-10"} flex flex-col items-center gap-4`}>
        <button type="button" onClick={onLike} aria-pressed={r.liked} aria-label={r.liked ? "Unlike" : "Like"} className={act}>
          <span className={circle}><Heart className={`w-6 h-6 ${r.liked ? "fill-red-500 text-red-500" : ""}`} /></span>{shortCount(r.likes)}
        </button>
        <Link href={`/post/${r.id}`} aria-label="Comments" className={act}><span className={circle}><MessageCircle className="w-6 h-6" /></span>{shortCount(r.comments)}</Link>
        {!r.author.isMe && (
          <TipButton targetType="post" targetId={r.id} creatorName={r.author.name} label="Tip"
            className="flex flex-col items-center gap-1 text-white text-[11px] font-bold [&>svg]:h-11 [&>svg]:w-11 [&>svg]:p-2.5 [&>svg]:rounded-full [&>svg]:bg-black/40" />
        )}
        <button type="button" onClick={onShare} aria-label="Share" className={act}><span className={circle}><Send className="w-6 h-6" /></span>Share</button>
        <button type="button" onClick={onSave} aria-pressed={r.saved} aria-label={r.saved ? "Unsave" : "Save"} className={act}>
          <span className={circle}><Bookmark className={`w-6 h-6 ${r.saved ? "fill-white" : ""}`} /></span>{r.saved ? "Saved" : "Save"}
        </button>
      </div>

      <div className={`absolute left-4 right-20 ${r.item ? "bottom-24" : "bottom-6"} text-white`}>
        <p className="flex items-center gap-2">
          {r.author.username ? (
            <Link href={`/u/${r.author.username}`} className="flex items-center gap-2 min-w-0">
              {r.author.avatar ? <img src={r.author.avatar} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-white" /> : <span className="h-9 w-9 rounded-full bg-emerald-600 grid place-items-center text-xs font-bold ring-2 ring-white">{initials(r.author.name)}</span>}
              <b className="truncate">{r.author.name}</b>
            </Link>
          ) : <b>{r.author.name}</b>}
          {!r.author.isMe && (
            <button type="button" onClick={onFollow} className={`shrink-0 rounded-full border border-white px-2.5 py-0.5 text-xs font-bold ${r.author.following ? "bg-white text-gray-900" : ""}`}>{r.author.following ? "Following" : "Follow"}</button>
          )}
        </p>
        {r.caption && <p className="mt-2 text-sm line-clamp-3 whitespace-pre-line">{r.caption}</p>}
        {r.audio && <p className="mt-1 text-xs flex items-center gap-1 opacity-90"><Music2 className="w-3.5 h-3.5" aria-hidden="true" />{r.audio}</p>}
      </div>

      {r.item && (
        <button type="button" onClick={onShop} data-testid="reel-product" className="absolute left-3 right-3 bottom-4 rounded-xl bg-white/95 dark:bg-zinc-900/95 p-2.5 flex items-center gap-3 shadow-lg text-left">
          {r.item.cover ? <img src={r.item.cover} alt="" className="h-11 w-11 rounded-lg object-cover" /> : <span className="h-11 w-11 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-800 text-white grid place-items-center"><ShoppingBag className="w-5 h-5" aria-hidden="true" /></span>}
          <span className="flex-1 min-w-0">
            <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-1"><ShoppingBag className="w-3 h-3" aria-hidden="true" />In this reel · {r.item.label}</span>
            <b className="block truncate text-sm text-gray-900 dark:text-white">{r.item.title}</b>
          </span>
          <span className="shrink-0 rounded-full bg-emerald-600 text-white text-sm font-bold px-3 py-1.5">{r.author.isMe ? "Your item" : price ? `${price} · ${r.item.kind === "event" ? "Tickets" : "Buy"}` : r.item.action.label}</span>
        </button>
      )}
    </section>
  );
}
