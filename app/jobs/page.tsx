"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import ApplyGate from "@/components/ApplyGate";
import PostCollabButton from "@/components/home/PostCollabButton";
import { ConfirmFeature, FeatureDialog, MyPostsCard } from "@/components/jobs/Feature";
import { ApplyDialog, type Match } from "@/components/home/MatchedForYou";
import { useProStatus } from "@/lib/hooks/useProStatus";
import { useRouter } from "next/navigation";
import { MapPin, MessageCircle, Pin, Search, Users } from "lucide-react";
import { ApplicationsCard, GetHeardSection, WantedSection, WorkComesCard, useJobsExtras } from "@/components/jobs/JobsExtras";
import PromoPost from "@/components/messages/PromoPost";
import GrowRail from "@/components/messages/GrowRail";
import MiniMix from "@/components/notifications/MiniMix";
import WhatsNew from "@/components/notifications/WhatsNew";
import NewsToast, { type Toast } from "@/components/notifications/NewsToast";

const JOBS_TOASTS: Toast[] = [
  { title: "Get noticed by bookers", body: "Boost your profile to the top of People you may know, with a Featured label.", cta: "Boost my profile", href: "/boost" },
  { title: "Let the work come to you", body: "Offer a service and people can book and pay you safely, no applying needed.", cta: "Create a service", href: "/services/new" },
  { title: "Get your demo heard", body: "Pitch your track to curators, A&R and labels on GRID.", cta: "Pitch a track", href: "/submit" },
];
type Listing = Match & { fromNetwork?: boolean; featured?: boolean };

// Real opportunities board (table: opportunities). Replaces a hard-coded mock-up.

const FILTERS = [
  { value: "", label: "All" },
  { value: "collab", label: "Collabs" },
  { value: "gig", label: "Gigs" },
  { value: "booking", label: "Bookings" },
  { value: "session", label: "Session work" },
  { value: "remix", label: "Remixes" },
  { value: "job", label: "Jobs" },
];

const APPLIED_KEY = "grid:matches:applied"; // shared with Matched For You

function readApplied(): string[] {
  try {
    return JSON.parse(localStorage.getItem(APPLIED_KEY) || "[]");
  } catch {
    return [];
  }
}

function deadlineText(iso: string | null) {
  if (!iso) return null;
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "Closes today";
  if (days === 1) return "Closes tomorrow";
  if (days <= 7) return `Closes in ${days} days`;
  return `Closes ${new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}

/** Closes within 3 days. */
function isUrgent(iso: string | null) {
  return !!iso && new Date(iso).getTime() - Date.now() <= 3 * 86_400_000;
}

export default function JobsPage() {
  const { recordApplication, hasHitLimit } = useProStatus();
  const router = useRouter();
  const extras = useJobsExtras();
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState({ q: "", city: "", remote: false });
  const [draft, setDraft] = useState({ q: "", city: "", remote: false });
  const [chatBusy, setChatBusy] = useState<string | null>(null);
  const [chatErr, setChatErr] = useState<{ id: string; text: string } | null>(null);
  const [items, setItems] = useState<Listing[] | null>(null);
  const [applied, setApplied] = useState<string[]>([]);
  const [applying, setApplying] = useState<Match | null>(null);
  const [showGate, setShowGate] = useState(false);
  // Featured posts: ?post=1 opens "Post", ?featured=<session> confirms a payment, ?by=<member> shows one member's gigs.
  const [qs, setQs] = useState<{ post: boolean; featured: string | null; by: string | null } | null>(null);
  const [featuring, setFeaturing] = useState<{ id: string; title: string } | null>(null);
  const [postsKey, setPostsKey] = useState(0);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const t = setTimeout(() => setQs({ post: p.get("post") === "1", featured: p.get("featured"), by: /^[0-9a-f-]{36}$/i.test(p.get("by") ?? "") ? p.get("by") : null }), 0);
    return () => clearTimeout(t);
  }, []);

  const byMember = qs?.by ?? null;
  const load = useCallback(() => {
    setItems(null);
    const sp = new URLSearchParams({ limit: "20" });
    if (filter) sp.set("category", filter);
    if (search.q) sp.set("q", search.q);
    if (search.city) sp.set("city", search.city);
    if (search.remote) sp.set("remote", "1");
    if (byMember) sp.set("by", byMember);
    const url = `/api/matches?${sp}`;
    fetch(url, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { matches: [] }))
      .then((d) => setItems(d.matches ?? []))
      .catch(() => setItems([]));
  }, [filter, search, byMember]);

  useEffect(load, [load]);
  useEffect(() => setApplied(readApplied()), []);

  async function messagePoster(m: Listing) {
    setChatBusy(m.id); setChatErr(null);
    const r = await fetch(`/api/matches/${m.id}/chat`, { method: "POST" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setChatBusy(null);
    if (r?.ok && j.conversationId) router.push(`/messages/${j.conversationId}?draft=${encodeURIComponent(`Hi, I saw "${m.title}" on GRID and I'd like to know more.`)}`);
    else setChatErr({ id: m.id, text: j.error || "Couldn't start the chat." });
  }

  function startApply(m: Match) {
    if (hasHitLimit) return setShowGate(true);
    setApplying(m);
  }

  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 py-6 grid grid-cols-12 gap-6">
        {/* LEFT */}
        <aside className="col-span-12 lg:col-span-3 space-y-3">
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-4 shadow-sm">
            <h3 className="font-bold text-gray-900 dark:text-white text-base">Looking for someone?</h3>
            <p className="text-xs text-gray-500 mt-1">Post a gig or collab for free. Applications arrive in your Messages.</p>
            {qs && <PostCollabButton autoOpen={qs.post} onPosted={(o) => { load(); setPostsKey((k) => k + 1); if (o) setFeaturing(o); }} />}
          </div>
          <MyPostsCard refreshKey={postsKey} />

          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-4 shadow-sm">
            <h3 className="font-bold text-gray-900 dark:text-white text-base mb-3">Filter by type</h3>
            <div className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFilter(f.value)}
                  aria-pressed={filter === f.value}
                  className={`text-left text-sm font-semibold px-3 py-2 rounded-lg transition-colors ${
                    filter === f.value
                      ? "bg-emerald-600 text-white"
                      : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800 hover:text-emerald-700"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <ApplicationsCard />
        </aside>

        {/* LIST */}
        <main className="col-span-12 lg:col-span-6 space-y-4 min-w-0">
          {qs?.featured && <ConfirmFeature sessionId={qs.featured} onDone={() => { load(); setPostsKey((k) => k + 1); }} />}
          {qs?.by && <p className="rounded-xl bg-sky-50 dark:bg-sky-900/20 text-sky-900 dark:text-sky-200 px-4 py-2 text-sm flex items-center justify-between gap-2" data-testid="jobs-by">Open gigs from one member <button type="button" onClick={() => { setQs({ ...qs, by: null }); router.replace("/jobs"); }} className="font-bold underline">Show all</button></p>}
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-6 shadow-sm">
            <h1 className="font-bold text-gray-900 dark:text-white text-lg">Gigs &amp; opportunities</h1>
            <p className="text-sm text-gray-500 mt-1">
              {filter ? "Newest first." : "Ranked for you by genre, city, role and pay. Add your genre and city on your profile for better matches."}
            </p>
            <form
              className="mt-3 flex flex-wrap gap-2"
              role="search"
              onSubmit={(e) => { e.preventDefault(); setSearch({ q: draft.q.trim(), city: draft.city.trim(), remote: draft.remote }); }}
            >
              <label className="flex-1 min-w-[10rem] flex items-center gap-2 rounded-full bg-gray-100 dark:bg-zinc-800 px-3 py-2 text-sm">
                <Search className="w-4 h-4 text-gray-500 shrink-0" aria-hidden="true" />
                <input value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} maxLength={80} placeholder="Role, genre or keyword" aria-label="Role, genre or keyword" className="w-full bg-transparent outline-none text-gray-900 dark:text-white placeholder:text-gray-500" />
              </label>
              <label className="w-36 flex items-center gap-2 rounded-full bg-gray-100 dark:bg-zinc-800 px-3 py-2 text-sm">
                <MapPin className="w-4 h-4 text-gray-500 shrink-0" aria-hidden="true" />
                <input value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} maxLength={60} placeholder="City" aria-label="City" className="w-full bg-transparent outline-none text-gray-900 dark:text-white placeholder:text-gray-500" />
              </label>
              <button type="button" aria-pressed={draft.remote} onClick={() => { const next = { ...draft, remote: !draft.remote }; setDraft(next); setSearch({ q: next.q.trim(), city: next.city.trim(), remote: next.remote }); }} className={`rounded-full px-3 py-2 text-xs font-bold ${draft.remote ? "bg-emerald-700 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>Remote</button>
              <button type="submit" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold">Search</button>
            </form>
          </div>

          {items === null ? (
            [0, 1, 2].map((i) => <div key={i} className="h-36 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse" />)
          ) : items.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-12 text-center shadow-sm">
              <h2 className="text-base font-bold text-gray-900 dark:text-white mb-2">No open opportunities{filter ? " of this type" : ""}{search.q || search.city || search.remote ? " match your search" : ""} right now</h2>
              <p className="text-gray-500 text-sm">Be the first: post a gig or collab with the button on the left. Below: people asking for help on the feed right now.</p>
            </div>
          ) : (
            items.map((m: Listing) => {
              const done = applied.includes(m.id);
              const closes = deadlineText(m.deadline);
              return (
                <article key={m.id} className={`bg-white dark:bg-zinc-900 rounded-xl border p-6 shadow-sm hover:border-emerald-400 transition-colors ${m.featured ? "border-amber-300 ring-1 ring-amber-200 dark:border-amber-800 dark:ring-amber-900" : "border-gray-200 dark:border-zinc-800"}`} data-testid="job-card" data-featured={m.featured ? "1" : "0"}>
                  {m.featured && <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1" data-testid="job-featured"><Pin className="w-3 h-3" aria-hidden="true" />Featured</p>}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      {m.category && (
                        <span className="inline-block text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded mb-2 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                          {m.category}
                        </span>
                      )}
                      {isUrgent(m.deadline) && (
                        <span className="ml-1 inline-block text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded mb-2 bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" data-testid="urgent">Urgent</span>
                      )}
                      <h2 className="font-bold text-gray-900 dark:text-white text-base">{m.title}</h2>
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mt-0.5">{m.org}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {[m.remote ? "Remote" : m.location, m.compensation].filter(Boolean).join(" · ")}
                      </p>
                      {m.summary && <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 line-clamp-2">{m.summary}</p>}
                      {m.fromNetwork && <p className="mt-2 text-xs text-gray-500 flex items-center gap-1" data-testid="from-network"><Users className="w-3.5 h-3.5" aria-hidden="true" />From your network</p>}
                      {!filter && (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-3 font-medium bg-emerald-50 dark:bg-emerald-900/20 w-fit px-2 py-1 rounded-md">
                          {m.score}% match · {m.reasons.join(" + ")}
                        </p>
                      )}
                    </div>
                    {closes && <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">{closes}</span>}
                  </div>
                  <div className="flex gap-2 mt-4 pt-4 border-t border-gray-100 dark:border-zinc-800">
                    {m.canApply ? (
                      <button
                        type="button"
                        onClick={() => startApply(m)}
                        disabled={done}
                        className={`text-sm font-semibold px-5 py-1.5 rounded-full transition-colors ${
                          done ? "bg-gray-200 text-gray-600 dark:bg-zinc-700 dark:text-gray-300" : "bg-emerald-600 hover:bg-emerald-700 text-white"
                        }`}
                      >
                        {done ? "Applied ✓" : "Apply"}
                      </button>
                    ) : (
                      <span className="text-xs text-gray-500 self-center">This older listing can&apos;t take applications.</span>
                    )}
                    {m.canApply && (
                      <button type="button" onClick={() => messagePoster(m)} disabled={!!chatBusy} className="text-sm font-semibold px-4 py-1.5 rounded-full border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 hover:text-emerald-700 inline-flex items-center gap-1 disabled:opacity-60">
                        <MessageCircle className="w-4 h-4" aria-hidden="true" />{chatBusy === m.id ? "…" : "Message"}
                      </button>
                    )}
                    {chatErr?.id === m.id && <span role="alert" className="text-xs text-red-600 self-center">{chatErr.text} <Link href="/pro" className="underline">See plans</Link></span>}
                  </div>
                </article>
              );
            })
          )}

          {extras && <WantedSection d={extras} />}
          {extras && <GetHeardSection d={extras} />}
          <WorkComesCard />
        </main>

        {/* RIGHT: promotions, music and GRID products */}
        <aside className="col-span-12 lg:col-span-3 space-y-4 min-w-0" aria-label="More on GRID">
          <PromoPost compact />
          <MiniMix />
          <WhatsNew />
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4"><GrowRail /></div>
        </aside>
      </div>
      <NewsToast items={JOBS_TOASTS} storageKey="grid:news-toast:jobs" />

      {featuring && <FeatureDialog post={featuring} justPosted onClose={() => setFeaturing(null)} />}
      {applying && (
        <ApplyDialog
          match={applying}
          onClose={() => setApplying(null)}
          onSent={() => {
            recordApplication();
            const next = [...readApplied(), applying.id];
            try {
              localStorage.setItem(APPLIED_KEY, JSON.stringify(next.slice(-200)));
            } catch {
              /* storage unavailable */
            }
            setApplied(next);
            setApplying(null);
          }}
        />
      )}
      <ApplyGate open={showGate} onClose={() => setShowGate(false)} />
    </div>
  );
}
