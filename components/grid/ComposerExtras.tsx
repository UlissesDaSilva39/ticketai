"use client";

// New parts of the home post box: post types, release details, genres,
// @tagging, "Write it for me" and Boost. GridComposer uses these.
import { useEffect, useState } from "react";
import Link from "next/link";
import { AtSign, BarChart3, Check, Disc3, Handshake, Hash, Layers, Loader2, Rocket, Search, ShoppingBag, Sparkles, Ticket, X } from "lucide-react";
import { JUKE_GENRES } from "@/lib/juke/core";
import { AUDIENCES, embedFor, LOOKING_ROLES, MAX_POLL_OPTIONS, MAX_TAGS, POLL_DAYS, RELEASE_CTAS, CTAS, serviceCategoriesFor, type CtaKind, type PostType } from "@/lib/posts/kinds";
import { Clock, Globe2, Lock, Plus, Users } from "lucide-react";
import { gbp, ITEM_KINDS, type ItemKind, type ShopItem } from "@/lib/posts/shop";

const input = "w-full rounded-md border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500";
const label = "block text-[11px] font-bold uppercase tracking-wide text-gray-500";

const TYPE_ICONS: Record<PostType, typeof Sparkles> = { update: Sparkles, release: Disc3, gig: Ticket, looking_for: Handshake, poll: BarChart3, sell: ShoppingBag, wanted: Search, remix: Layers };
export const TYPE_HINT: Record<PostType, string> = {
  update: "Share a track, a gig, or what you're working on…",
  release: "Tell people about your release. Tag who worked on it with @…",
  gig: "What's the show? Who's playing? Why should people come?",
  looking_for: "Describe what you need: the sound, the project, the dates…",
  poll: "Ask your question…",
  sell: "Tell people about it: what's special, who it's for…",
  wanted: "What are you looking to buy or license? Be specific…",
  remix: "Tell producers about the track and the remix you'd love to hear…",
};

/** One row of chips: what kind of post this is. */
export function TypeChips({ value, onChange, types }: { value: PostType; onChange: (t: PostType) => void; types: { id: PostType; label: string }[] }) {
  return (
    <div role="radiogroup" aria-label="Post type" className="flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-1 -mx-1 px-1">
      {types.map((t) => {
        const I = TYPE_ICONS[t.id];
        const on = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(t.id)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold border transition-colors ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 hover:text-emerald-700"}`}
          >
            <I className="w-3.5 h-3.5" aria-hidden="true" />
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export type ReleaseDetails = { link: string; credits: string; date: string; cta: CtaKind; ctaUrl: string };
export const emptyRelease: ReleaseDetails = { link: "", credits: "", date: "", cta: "listen", ctaUrl: "" };

/** Link player, credits, date and the post's button for a New release. */
export function ReleasePanel({ value, onChange, hasAudio }: { value: ReleaseDetails; onChange: (v: ReleaseDetails) => void; hasAudio: boolean }) {
  const embed = value.link.trim() ? embedFor(value.link) : null;
  const set = (k: keyof ReleaseDetails) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="mt-3 rounded-xl border border-gray-200 dark:border-zinc-700 p-3 space-y-3">
      <div>
        <label className={label} htmlFor="release-link">Spotify, YouTube or SoundCloud link</label>
        <input id="release-link" value={value.link} onChange={set("link")} maxLength={300} inputMode="url" placeholder={hasAudio ? "Optional: you've attached the audio" : "https://open.spotify.com/track/…"} className={`mt-1 ${input}`} />
        {value.link.trim() && (
          <p className={`mt-1 text-[11px] font-semibold ${embed ? "text-emerald-700" : "text-red-600"}`}>
            {embed ? `✓ ${embed.provider} player will show on your post` : "Paste a Spotify, YouTube or SoundCloud link"}
          </p>
        )}
        {!value.link.trim() && !hasAudio && <p className="mt-1 text-[11px] text-gray-500">Or attach the track with Audio below.</p>}
      </div>
      <div className="grid sm:grid-cols-3 gap-2">
        <div className="sm:col-span-2">
          <label className={label} htmlFor="release-credits">Credits</label>
          <input id="release-credits" value={value.credits} onChange={set("credits")} maxLength={200} placeholder="e.g. feat. Ama · prod. Kofi Beats" className={`mt-1 ${input}`} />
        </div>
        <div>
          <label className={label} htmlFor="release-date">Release date</label>
          <input id="release-date" type="date" value={value.date} onChange={set("date")} className={`mt-1 ${input}`} />
          <p className="mt-0.5 text-[11px] text-gray-500">{value.date ? "" : "Empty = out now"}</p>
        </div>
      </div>
      <div className="grid sm:grid-cols-3 gap-2">
        <div>
          <label className={label} htmlFor="release-cta">Button</label>
          <select id="release-cta" value={value.cta} onChange={set("cta")} className={`mt-1 ${input}`}>
            {CTAS.filter((c) => RELEASE_CTAS.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="release-cta-url">Button link</label>
          <input id="release-cta-url" value={value.ctaUrl} onChange={set("ctaUrl")} maxLength={300} inputMode="url" placeholder={embed ? "Uses your link above" : "https://… (pre-save, shop, store)"} className={`mt-1 ${input}`} />
        </div>
      </div>
    </div>
  );
}

/** Genre chips (saved as #tags on the post). */
export function GenrePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="mt-3">
      <p className={label}>Genres <span className="normal-case font-normal">({value.length}/{MAX_TAGS})</span></p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {JUKE_GENRES.map((g) => {
          const on = value.includes(g.id);
          return (
            <button
              key={g.id}
              type="button"
              aria-pressed={on}
              disabled={!on && value.length >= MAX_TAGS}
              onClick={() => onChange(on ? value.filter((x) => x !== g.id) : [...value, g.id])}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold border disabled:opacity-40 ${on ? "bg-emerald-50 border-emerald-500 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500"}`}
            >
              {on && <Check className="w-3 h-3" aria-hidden="true" />}
              {g.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Person = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; headline?: string | null; role?: string | null };

/** Search GRID members and tag them with @username. */
export function PeoplePicker({ onClose, onPick }: { onClose: () => void; onPick: (username: string) => void }) {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      fetch("/api/people?tab=discover&q=" + encodeURIComponent(q), { credentials: "include", cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { people: [] }))
        .then((d) => setPeople(((d.people ?? []) as Person[]).filter((p) => p.username).slice(0, 12)))
        .catch(() => setPeople([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="tag-title">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 id="tag-title" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><AtSign className="w-5 h-5 text-emerald-600" aria-hidden="true" />Tag someone</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-500"><X className="w-5 h-5" /></button>
        </div>
        <p className="mt-1 text-xs text-gray-500">They&apos;ll get a notification when you publish.</p>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or @username" aria-label="Search members" className={`mt-3 ${input} py-2`} />
        <ul className="mt-3 max-h-80 overflow-y-auto space-y-1">
          {people === null ? (
            <li className="p-3 text-sm text-gray-500">Loading…</li>
          ) : people.length === 0 ? (
            <li className="p-3 text-sm text-gray-500">No members found{q ? ` for “${q}”` : ""}.</li>
          ) : (
            people.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => onPick(p.username!)} className="w-full flex items-center gap-3 rounded-lg p-2 text-left hover:bg-emerald-50 dark:hover:bg-zinc-800">
                  {p.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.avatar_url} alt="" className="h-9 w-9 rounded-full object-cover" />
                  ) : (
                    <span className="h-9 w-9 rounded-full bg-emerald-600 text-white grid place-items-center text-xs font-bold">{(p.full_name || p.username || "?").slice(0, 2).toUpperCase()}</span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-900 dark:text-white truncate">{p.full_name && !p.full_name.includes("@") ? p.full_name : p.username}</span>
                    <span className="block text-xs text-gray-500 truncate">@{p.username}{p.headline ? ` · ${p.headline}` : ""}</span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

/** "Write it for me": the Marketing assistant drafts the post (uses the daily AI allowance). */
export function AiWriter({ start, onClose, onUse }: { start: string; onClose: () => void; onUse: (text: string) => void }) {
  const [about, setAbout] = useState(start);
  const [tone, setTone] = useState("Friendly");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; upgrade?: string | null } | null>(null);
  const [result, setResult] = useState<{ text: string; checks: string[]; left?: number } | null>(null);
  async function write() {
    if (!about.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/assistant/draft", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ assistant: "marketing", task: "post", input: { about, tone } }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setErr({ text: d.error || "The assistant couldn't write that. Try again.", upgrade: d.upgrade });
      const draft = (d.drafts ?? []).find((x: { use_as: string }) => x.use_as === "grid_post") ?? (d.drafts ?? [])[0];
      if (!draft?.text) return setErr({ text: "The assistant couldn't write that one. Try rewording it." });
      setResult({ text: String(draft.text).slice(0, 2000), checks: d.check_before_sending ?? [], left: d.left });
    } catch {
      setErr({ text: "Couldn't reach the assistant. Try again." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="ai-title">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 id="ai-title" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><Sparkles className="w-5 h-5 text-emerald-600" aria-hidden="true" />Write it for me</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-500"><X className="w-5 h-5" /></button>
        </div>
        {!result ? (
          <>
            <label className={`${label} mt-3`} htmlFor="ai-about">What&apos;s the post about?</label>
            <textarea id="ai-about" rows={3} maxLength={600} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="e.g. My new single Lagos Lights is out Friday, produced with Kofi Beats" className={`mt-1 ${input} py-2`} />
            <div className="mt-2 flex items-end justify-between gap-2">
              <label className="text-xs font-semibold text-gray-600">Tone
                <select value={tone} onChange={(e) => setTone(e.target.value)} className={`mt-1 ${input} !w-auto`}>
                  {["Friendly", "Professional", "Bold", "Warm and personal"].map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <button type="button" onClick={write} disabled={busy || !about.trim()} className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold px-4 py-2 rounded-md">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}{busy ? "Writing…" : "Write it"}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-gray-500">Uses one of your daily AI drafts. You can edit everything before publishing.</p>
          </>
        ) : (
          <>
            <p className="mt-3 whitespace-pre-wrap rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 text-sm text-gray-900 dark:text-white">{result.text}</p>
            {result.checks.length > 0 && <ul className="mt-2 list-disc ml-5 text-xs text-amber-800">{result.checks.map((c, i) => <li key={i}>Check: {c}</li>)}</ul>}
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-500">{typeof result.left === "number" ? `${result.left} AI drafts left today` : ""}</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setResult(null)} className="text-sm font-semibold text-gray-600 px-3 py-2">Try again</button>
                <button type="button" onClick={() => onUse(result.text)} className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 rounded-md">Use this</button>
              </div>
            </div>
          </>
        )}
        {err && (
          <p role="alert" className="mt-2 text-xs text-red-600">
            {err.text} {err.upgrade && <Link href={err.upgrade} className="font-bold underline">See plans</Link>}
          </p>
        )}
      </div>
    </div>
  );
}

/** Boost 24h: Premium members switch it on; everyone else sees what it is. */
export function BoostToggle({ tier, on, onChange }: { tier: "free" | "pro" | "premium"; on: boolean; onChange: (v: boolean) => void }) {
  if (tier !== "premium") {
    return (
      <Link href="/pro" title="Pin your post to the top of the feed for 24 hours (GRID Premium)" className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100">
        <Rocket className="w-3.5 h-3.5" aria-hidden="true" />Boost · Premium
      </Link>
    );
  }
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)} title="Pin to the top of the feed for 24 hours" className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-bold transition-colors ${on ? "border-amber-500 bg-amber-500 text-white" : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"}`}>
      <Rocket className="w-3.5 h-3.5" aria-hidden="true" />{on ? "Boost on · 24h" : "Boost 24h"}
    </button>
  );
}

export type LookingDetails = { roles: string[]; where: string; when: string; budget: string };
export const emptyLooking: LookingDetails = { roles: [], where: "", when: "", budget: "" };
const SERVICE_NAMES: Record<string, string> = { musician: "session musicians", engineer: "sound engineers", dj: "DJs" };

/** Who you need, where, when and the budget. Replies come as messages. */
export function LookingPanel({ value, onChange }: { value: LookingDetails; onChange: (v: LookingDetails) => void }) {
  const set = (k: "where" | "when" | "budget") => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value });
  const cats = serviceCategoriesFor(value.roles);
  return (
    <div className="mt-3 rounded-xl border border-gray-200 dark:border-zinc-700 p-3 space-y-3">
      <div>
        <p className={label}>Who are you looking for?</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {LOOKING_ROLES.map((r) => {
            const on = value.roles.includes(r.id);
            return (
              <button key={r.id} type="button" aria-pressed={on} disabled={!on && value.roles.length >= 6} onClick={() => onChange({ ...value, roles: on ? value.roles.filter((x) => x !== r.id) : [...value.roles, r.id] })}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold border disabled:opacity-40 ${on ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500"}`}>
                {on && <Check className="w-3 h-3" aria-hidden="true" />}{r.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid sm:grid-cols-3 gap-2">
        <div><label className={label} htmlFor="lf-where">Where</label><input id="lf-where" value={value.where} onChange={set("where")} maxLength={80} placeholder="e.g. London or remote" className={`mt-1 ${input}`} /></div>
        <div><label className={label} htmlFor="lf-when">When</label><input id="lf-when" value={value.when} onChange={set("when")} maxLength={80} placeholder="e.g. March 2027" className={`mt-1 ${input}`} /></div>
        <div><label className={label} htmlFor="lf-budget">Budget</label><input id="lf-budget" value={value.budget} onChange={set("budget")} maxLength={80} placeholder="e.g. Paid · £200–£400" className={`mt-1 ${input}`} /></div>
      </div>
      <p className="text-[11px] text-gray-500">Your post gets an <b className="text-gray-700 dark:text-gray-300">I&apos;m interested</b> button: replies come to your Messages.</p>
      {cats.length > 0 && (
        <p className="text-xs text-emerald-900 dark:text-emerald-200 rounded-lg bg-emerald-50/60 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900 px-3 py-2">
          Need someone sooner? Book {cats.map((c, i) => <span key={c}>{i ? " or " : ""}<Link href={`/services?category=${c}`} className="font-bold underline">{SERVICE_NAMES[c] ?? c}</Link></span>)} on GRID Services, with payment held until the job&apos;s done.
        </p>
      )}
    </div>
  );
}

export type PollDetails = { options: string[]; days: number };
export const emptyPoll: PollDetails = { options: ["", ""], days: 3 };

/** 2–4 options, open for 1, 3 or 7 days. */
export function PollPanel({ value, onChange }: { value: PollDetails; onChange: (v: PollDetails) => void }) {
  const setOpt = (i: number, t: string) => onChange({ ...value, options: value.options.map((o, j) => (j === i ? t : o)) });
  return (
    <div className="mt-3 rounded-xl border border-gray-200 dark:border-zinc-700 p-3 space-y-2">
      {value.options.map((o, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-4 text-xs font-bold text-gray-400">{i + 1}</span>
          <input aria-label={`Option ${i + 1}`} value={o} onChange={(e) => setOpt(i, e.target.value)} maxLength={80} placeholder={i === 0 ? "e.g. Lagos Lights (remix)" : "Another option"} className={input} />
          {value.options.length > 2 && (
            <button type="button" aria-label={`Remove option ${i + 1}`} onClick={() => onChange({ ...value, options: value.options.filter((_, j) => j !== i) })} className="text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>
          )}
        </div>
      ))}
      <div className="flex items-center justify-between gap-2 pt-1">
        {value.options.length < MAX_POLL_OPTIONS ? (
          <button type="button" onClick={() => onChange({ ...value, options: [...value.options, ""] })} className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400"><Plus className="w-3.5 h-3.5" aria-hidden="true" />Add option</button>
        ) : <span />}
        <label className="text-xs font-semibold text-gray-600 dark:text-gray-400 flex items-center gap-2">Open for
          <select value={value.days} onChange={(e) => onChange({ ...value, days: Number(e.target.value) })} className={`${input} !w-auto`}>
            {POLL_DAYS.map((d) => <option key={d} value={d}>{d === 1 ? "1 day" : d === 7 ? "1 week" : `${d} days`}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}

const AUD_ICON = { everyone: Globe2, followers: Users, backstage: Lock } as const;
/** Local date-time string for <input type="datetime-local"> (the member's own clock). */
function localInput(ms: number) {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Who can see the post, and whether it goes out now or at a set time. */
export function AudienceWhen({ audience, onAudience, when, onWhen }: { audience: string; onAudience: (a: string) => void; when: string; onWhen: (w: string) => void }) {
  const scheduling = !!when;
  const [min, setMin] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setMin(localInput(Date.now() + 10 * 60 * 1000)), 0);
    return () => clearTimeout(t);
  }, [scheduling]);
  const I = AUD_ICON[audience as keyof typeof AUD_ICON] ?? Globe2;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 dark:border-zinc-700 pl-2.5 text-xs font-semibold text-gray-700 dark:text-gray-300">
        <I className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="sr-only">Who can see this post</span>
        <select value={audience} onChange={(e) => onAudience(e.target.value)} className="bg-transparent py-1.5 pr-2 text-xs font-semibold focus:outline-none" title={AUDIENCES.find((a) => a.id === audience)?.hint}>
          {AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </label>
      {!scheduling ? (
        <button type="button" onClick={() => onWhen(localInput(Date.now() + 24 * 3600 * 1000))} className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 dark:border-zinc-700 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:border-emerald-500">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />Now · Schedule
        </button>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500 px-2 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <label className="sr-only" htmlFor="schedule-at">Publish at</label>
          <input id="schedule-at" type="datetime-local" value={when} min={min} onChange={(e) => e.target.value && onWhen(e.target.value)} className="bg-transparent text-xs focus:outline-none" />
          <button type="button" aria-label="Post now instead" onClick={() => onWhen("")} className="text-gray-400 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
        </span>
      )}
    </div>
  );
}

export type SellPick = { kind: ItemKind; id: string; title: string } | null;

/** Pick one thing you already sell on GRID (or list something new). */
export function SellPanel({ value, onChange, tier }: { value: SellPick; onChange: (v: SellPick) => void; tier: "free" | "pro" | "premium" }) {
  const [items, setItems] = useState<Record<ItemKind, ShopItem[]> | null>(null);
  const [err, setErr] = useState(false);
  const [tab, setTab] = useState<ItemKind>(value?.kind ?? "listing");
  useEffect(() => {
    let live = true;
    fetch("/api/posts/sellable", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (!live) return;
        const its = d.items as Record<ItemKind, ShopItem[]>;
        setItems(its);
        // Open the first tab that has something in it.
        if (!value) { const first = ITEM_KINDS.find((k) => its[k.id]?.length); if (first) setTab(first.id); }
      })
      .catch(() => live && setErr(true));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const list = items?.[tab] ?? [];
  const kind = ITEM_KINDS.find((k) => k.id === tab)!;
  return (
    <div className="mt-3 space-y-2">
      <div className="rounded-xl border border-gray-200 dark:border-zinc-700 overflow-hidden">
        <div role="tablist" aria-label="What are you selling?" className="flex gap-1 overflow-x-auto border-b border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-800/60 px-2 pt-2">
          {ITEM_KINDS.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={tab === k.id} onClick={() => setTab(k.id)}
              className={`whitespace-nowrap rounded-t-md px-3 py-1.5 text-xs font-bold ${tab === k.id ? "bg-white dark:bg-zinc-900 text-emerald-700 border border-b-0 border-gray-200 dark:border-zinc-700" : "text-gray-600 dark:text-gray-400 hover:text-emerald-700"}`}>
              {k.label}{items?.[k.id]?.length ? <>{" "}<span className="text-gray-400">({items[k.id].length})</span></> : null}
            </button>
          ))}
        </div>
        <ul className="max-h-60 overflow-y-auto">
          {err ? <li className="px-3 py-3 text-sm text-red-600">Couldn&apos;t load your items. Try again.</li>
            : !items ? <li className="px-3 py-3 text-sm text-gray-500"><Loader2 className="inline w-4 h-4 animate-spin mr-1" aria-hidden="true" />Loading your items…</li>
            : list.length === 0 ? <li className="px-3 py-3 text-sm text-gray-500">Nothing in {kind.label.toLowerCase()} yet.</li>
            : list.map((i) => {
              const on = value?.id === i.id;
              return (
                <li key={i.id}>
                  <button type="button" aria-pressed={on} onClick={() => onChange(on ? null : { kind: tab, id: i.id, title: i.title })} className={`w-full flex items-center gap-3 px-3 py-2 text-left ${on ? "bg-emerald-50 dark:bg-emerald-900/20" : "hover:bg-gray-50 dark:hover:bg-zinc-800"}`}>
                    {i.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={i.cover} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                    ) : <span className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-800 text-white grid place-items-center flex-shrink-0 text-xs font-bold">{i.label.slice(0, 2).toUpperCase()}</span>}
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-gray-900 dark:text-white truncate">{i.title}</span>
                      <span className="block text-xs text-gray-500 truncate">{[i.label, i.free ? "Free" : i.pricePence !== null ? `${i.priceFrom ? "from " : ""}${gbp(i.pricePence)}` : null, i.proof].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className={`w-5 h-5 rounded-full border-2 grid place-items-center flex-shrink-0 ${on ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300"}`}>{on && <Check className="w-3 h-3" aria-hidden="true" />}</span>
                  </button>
                </li>
              );
            })}
        </ul>
        <div className="px-3 py-2 border-t border-gray-100 dark:border-zinc-800">
          <Link href={kind.newHref} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">+ List something new in {kind.label}</Link>
        </div>
      </div>
      {tier !== "premium" && (
        <p className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          ⚡ Premium sellers pay half the GRID fee on services and can Boost sale posts to the top of the feed. <Link href="/pro" className="font-bold underline">See plans</Link>
        </p>
      )}
    </div>
  );
}

export type RemixPick = { id: string; title: string } | null;
type RemixTrack = { id: string; title: string; status: string; stemsPricePence: number; artistPct: number; stems: number; remixes: number };

/** Pick one of your tracks open for remixes (or open a new one). */
export function RemixPanel({ value, onChange }: { value: RemixPick; onChange: (v: RemixPick) => void }) {
  const [tracks, setTracks] = useState<RemixTrack[] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/remix/tracks?mine=1", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => live && setTracks(((d.tracks ?? []) as RemixTrack[]).filter((t) => t.status === "open")))
      .catch(() => live && setErr(true));
    return () => { live = false; };
  }, []);
  return (
    <div className="mt-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-900/10 overflow-hidden" data-testid="remix-panel">
      <p className="px-3 pt-3 text-sm font-bold text-emerald-900 dark:text-emerald-200">Open a track for remixes</p>
      <p className="px-3 text-xs text-emerald-900/80 dark:text-emerald-200/80">Your post gets a <b>Buy stems</b> button. Approved remixes are split automatically.</p>
      <ul className="mt-2 max-h-52 overflow-y-auto">
        {err ? <li className="px-3 py-2 text-sm text-red-600">Couldn&apos;t load your tracks. Try again.</li>
          : !tracks ? <li className="px-3 py-2 text-sm text-gray-500"><Loader2 className="inline w-4 h-4 animate-spin mr-1" aria-hidden="true" />Loading your tracks…</li>
          : tracks.length === 0 ? <li className="px-3 py-2 text-sm text-gray-600 dark:text-gray-400">You haven&apos;t opened a track for remixes yet.</li>
          : tracks.map((t) => {
            const on = value?.id === t.id;
            return (
              <li key={t.id}>
                <button type="button" aria-pressed={on} onClick={() => onChange(on ? null : { id: t.id, title: t.title })} className={`w-full flex items-center gap-3 px-3 py-2 text-left ${on ? "bg-white dark:bg-zinc-900" : "hover:bg-white/70 dark:hover:bg-zinc-800"}`}>
                  <span className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-400 to-rose-600 text-white grid place-items-center flex-shrink-0"><Layers className="w-5 h-5" aria-hidden="true" /></span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-gray-900 dark:text-white truncate">{t.title}</span>
                    <span className="block text-xs text-gray-500 truncate">{[t.stemsPricePence ? `Stems ${gbp(t.stemsPricePence)}` : "Free stems", `Split you ${t.artistPct}% / remixer ${100 - t.artistPct}%`, `${t.stems} stem${t.stems === 1 ? "" : "s"}`].join(" · ")}</span>
                  </span>
                  <span className={`w-5 h-5 rounded-full border-2 grid place-items-center flex-shrink-0 ${on ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300"}`}>{on && <Check className="w-3 h-3" aria-hidden="true" />}</span>
                </button>
              </li>
            );
          })}
      </ul>
      <div className="px-3 py-2 border-t border-emerald-100 dark:border-emerald-900">
        <Link href="/remix/new" className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">+ Open a new track for remixes (upload stems, set price and split)</Link>
      </div>
    </div>
  );
}

export { Hash, AtSign };
