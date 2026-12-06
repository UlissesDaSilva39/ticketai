"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgePoundSterling, Check, Disc3, ShoppingBag, Clapperboard, Crown, FileSignature, Music2, PenLine, Plus, Users, X } from "lucide-react";
import { STAGES, WRITER_ROLES, stageIndex } from "@/lib/writers/core";
import { Faces, type Who } from "@/components/writers/Avatars";
import { gbp } from "@/lib/posts/shop";
import BriefCard, { type BriefRow } from "@/components/writers/BriefCard";
import WriterProfileCard from "@/components/writers/WriterProfileCard";
import { Face } from "@/components/writers/Avatars";
import { roleName } from "@/lib/writers/core";

type Song = { id: string; title: string; genre: string | null; stage: string; earnings: { mine: number; total: number; sales: number } | null; updatedAt: string; mine: boolean; invited: boolean; invitedBy: string | null; inviteRole: string | null; writers: Who[]; sheet: { status: string; signed: number; total: number; needsMe: boolean } | null };
type Data = { ready: boolean; songs: Song[]; invites: Song[]; limit: number | null; owned: number; tier: string; earnedPence?: number; sales?: number };

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const GRADS = ["from-sky-400 to-indigo-700", "from-amber-400 to-rose-600", "from-emerald-400 to-emerald-800", "from-fuchsia-400 to-purple-800", "from-orange-300 to-red-700"];
const grad = (id: string) => GRADS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADS.length];

function nextStep(s: Song): { label: string; href: string; main: boolean } {
  const base = `/writers/${s.id}`;
  if (s.sheet?.needsMe) return { label: "Sign split sheet", href: `${base}?tab=splits`, main: true };
  if (s.writers.length < 2) return { label: "Invite a co-writer", href: `${base}?invite=1`, main: false };
  if (!s.sheet) return { label: "Agree splits", href: `${base}?tab=splits`, main: true };
  if (s.sheet.status !== "signed") return { label: "See split sheet", href: `${base}?tab=splits`, main: false };
  if (s.earnings) return { label: "See earnings", href: `${base}?tab=license`, main: false };
  return { label: "License it", href: `${base}?tab=license`, main: true };
}
function statusLine(s: Song) {
  if (s.earnings) return `Licensed ${s.earnings.sales} time${s.earnings.sales === 1 ? "" : "s"} · ${gbp(s.earnings.mine)} earned`;
  if (s.sheet && s.sheet.status !== "signed") return `Splits: ${s.sheet.signed} of ${s.sheet.total} signed`;
  if (s.sheet?.status === "signed") return "Splits signed by everyone";
  return s.genre ? s.genre : "Writing";
}

export default function WritersHub({ rail }: { rail: React.ReactNode }) {
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: "", genre: "", bpm: "", key: "", role: "composer" });
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [briefs, setBriefs] = useState<BriefRow[] | null>(null);
  const [cowriters, setCowriters] = useState<{ id: string; name: string; avatar: string | null; roles: string[]; hireRate: string | null }[]>([]);
  useEffect(() => {
    let live = true;
    fetch("/api/writers/briefs?limit=3", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((x) => live && setBriefs(x?.ready ? x.briefs : [])).catch(() => live && setBriefs([]));
    fetch("/api/writers/find?limit=3", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((x) => live && setCowriters(x?.writers ?? [])).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const load = useCallback(async () => {
    const r = await fetch("/api/writers", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json()); else setD({ ready: false, songs: [], invites: [], limit: null, owned: 0, tier: "free" });
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy("create"); setErr("");
    const r = await fetch("/api/writers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (r?.ok && j.id) return router.push(`/writers/${j.id}?invite=1&role=${form.role}`);
    setErr(j.error || "Couldn't start the song.");
  }
  async function respond(id: string, action: "accept" | "decline") {
    setBusy(id);
    await fetch(`/api/writers/${id}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    setBusy("");
    if (action === "accept") router.push(`/writers/${id}`); else void load();
  }

  const atLimit = !!d && d.limit !== null && d.owned >= d.limit;

  return (
    <>
      <main className="col-span-12 lg:col-span-6 space-y-4 min-w-0">
        <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="writers-hero">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">GRID Writers Room</p>
          <h1 className="text-2xl font-bold mt-1">Write together. Split fairly. Get paid.</h1>
          <p className="text-emerald-50/90 mt-2 text-sm">For composers, lyricists, arrangers and producers: co-write songs, agree splits, sign agreements and license your music, all in GRID.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => { setErr(""); setCreating(true); }} className="px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1"><Plus className="w-4 h-4" aria-hidden="true" />Start a song</button>
            <Link href="/writers/find" className="px-5 py-2.5 rounded-full font-bold border-2 border-white/70 hover:bg-white/10 inline-flex items-center gap-1"><Users className="w-4 h-4" aria-hidden="true" />Find co-writers</Link>
            <Link href="/licensing" className="px-5 py-2.5 rounded-full font-bold bg-amber-400 text-zinc-900 hover:bg-amber-300 inline-flex items-center gap-1" data-testid="hero-buy"><ShoppingBag className="w-4 h-4" aria-hidden="true" />Buy music</Link>
            <Link href="/licensing/new" className="px-5 py-2.5 rounded-full font-bold bg-emerald-400 text-emerald-950 hover:bg-emerald-300 inline-flex items-center gap-1" data-testid="hero-sell"><BadgePoundSterling className="w-4 h-4" aria-hidden="true" />Sell my music</Link>
            <Link href="/remix" className="px-5 py-2.5 rounded-full font-bold border-2 border-white/70 hover:bg-white/10 inline-flex items-center gap-1" data-testid="hero-remix"><Disc3 className="w-4 h-4" aria-hidden="true" />Remix my tracks</Link>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2 text-center text-[11px]">
            {[[PenLine, "Write"], [Users, "Split"], [FileSignature, "Sign"], [BadgePoundSterling, "License"]].map(([I, l], i) => { const Icon = I as typeof PenLine; return <div key={l as string} className="rounded-lg bg-white/10 py-2"><Icon className="w-4 h-4 mx-auto" aria-hidden="true" /><b className="block mt-1">{i + 1}. {l as string}</b></div>; })}
          </div>
        </section>

        {d && !d.ready && <p className={`${card} p-4 text-sm text-gray-600`} role="status">The Writers Room is being set up. Check back soon.</p>}

        {d && d.invites.length > 0 && (
          <section className={`${card} p-4 border-emerald-300`} data-testid="writer-invites">
            <h2 className="font-bold text-gray-900 dark:text-white">Invitations to co-write</h2>
            {d.invites.map((s) => (
              <div key={s.id} className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3">
                <span className={`w-10 h-10 rounded-lg bg-gradient-to-br ${grad(s.id)} grid place-items-center shrink-0`}><Music2 className="w-5 h-5 text-white" aria-hidden="true" /></span>
                <span className="flex-1 min-w-[10rem] text-sm"><b className="block text-gray-900 dark:text-white">{s.title}</b><span className="text-xs text-gray-600 dark:text-gray-400">{s.invitedBy ?? "A writer"} invited you as {WRITER_ROLES.find((r) => r.id === s.inviteRole)?.label.toLowerCase() ?? "a writer"}</span></span>
                <button type="button" disabled={!!busy} onClick={() => respond(s.id, "accept")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-60"><Check className="w-3.5 h-3.5" aria-hidden="true" />Join song</button>
                <button type="button" disabled={!!busy} onClick={() => respond(s.id, "decline")} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-3 py-1.5 disabled:opacity-60">Decline</button>
              </div>
            ))}
          </section>
        )}

        <section className={`${card} p-4`} data-testid="writer-songs">
          <div className="flex items-center justify-between"><h2 className="font-bold text-gray-900 dark:text-white">Your songs</h2>{d?.limit !== null && d && <span className="text-xs text-gray-500">{d.owned} of {d.limit} free songs</span>}</div>
          {!d ? <div className="mt-3 h-20 rounded-xl bg-gray-50 dark:bg-zinc-800 animate-pulse" /> : d.songs.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 p-6 text-center">
              <Music2 className="w-8 h-8 mx-auto text-emerald-600" aria-hidden="true" />
              <p className="mt-2 font-semibold text-gray-900 dark:text-white">No songs yet</p>
              <p className="text-sm text-gray-500">Start a song room, invite your co-writers and write together.</p>
              <button type="button" onClick={() => setCreating(true)} className="mt-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">Start a song</button>
            </div>
          ) : d.songs.map((s) => {
            const step = nextStep(s);
            const at = stageIndex(s.stage);
            return (
              <div key={s.id} className="mt-3 rounded-xl border border-gray-100 dark:border-zinc-800 p-3 flex flex-wrap sm:flex-nowrap items-center gap-3" data-testid="song-row">
                <Link href={`/writers/${s.id}`} className={`w-12 h-12 shrink-0 rounded-lg bg-gradient-to-br ${grad(s.id)} grid place-items-center`} aria-label={`Open ${s.title}`}><Music2 className="w-5 h-5 text-white" aria-hidden="true" /></Link>
                <span className="flex-1 min-w-0">
                  <Link href={`/writers/${s.id}`} className="block text-sm font-bold text-gray-900 dark:text-white hover:underline truncate">{s.title}</Link>
                  <span className="flex items-center gap-2 mt-0.5"><Faces people={s.writers} /><span className="text-xs text-gray-500 truncate">{statusLine(s)}</span></span>
                  <span className="mt-2 flex gap-1" aria-label={`Stage: ${STAGES[at].label}`}>{STAGES.map((st, i) => <span key={st.id} className={`flex-1 h-1.5 rounded-full ${i <= at ? "bg-emerald-500" : "bg-gray-200 dark:bg-zinc-700"}`} title={st.label} />)}</span>
                  <span className="text-[10px] text-gray-500">{STAGES[at].label}</span>
                </span>
                <Link href={step.href} className={`rounded-full text-xs font-bold px-3 py-1.5 whitespace-nowrap ${step.main ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "border border-emerald-600 text-emerald-700 dark:text-emerald-400"}`}>{step.label}</Link>
              </div>
            );
          })}
        </section>

        <section className={`${card} p-4`} data-testid="hub-briefs">
          <div className="flex items-center justify-between"><h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Clapperboard className="w-4 h-4 text-emerald-600" aria-hidden="true" />Briefs: music wanted</h2><Link href="/writers/briefs" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">All briefs</Link></div>
          <p className="text-xs text-gray-500">Film, TV, brands and artists looking for songs. Pitch a song from your Writers Room.</p>
          {briefs === null ? <div className="mt-3 h-16 rounded-xl bg-gray-50 dark:bg-zinc-800 animate-pulse" /> : briefs.length === 0 ? <p className="mt-2 text-sm text-gray-500">No open briefs right now.</p> : <div className="mt-2 space-y-2">{briefs.map((b) => <BriefCard key={b.id} b={b} />)}</div>}
          <Link href="/writers/briefs" className="mt-3 block text-xs text-gray-500">Need music? <b className="text-emerald-700 dark:text-emerald-400">Post a brief for free →</b></Link>
        </section>

        <section className={`${card} p-4`} data-testid="hub-cowriters">
          <div className="flex items-center justify-between"><h2 className="font-bold text-gray-900 dark:text-white">Find co-writers</h2><Link href="/writers/find" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See all</Link></div>
          {cowriters.length === 0 ? <p className="mt-2 text-sm text-gray-500">Composers, lyricists, arrangers and producers open to co-writing will show here. <Link href="/writers/find" className="text-emerald-700 font-bold">Browse writers</Link></p> : (
            <ul className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">{cowriters.map((w) => (
              <li key={w.id} className="rounded-xl border border-gray-200 dark:border-zinc-800 p-3 text-center">
                <span className="mx-auto block w-fit"><Face p={w} size="w-12 h-12 text-xs" /></span>
                <b className="block mt-1 text-sm text-gray-900 dark:text-white">{w.name}</b>
                <span className="block text-[11px] text-gray-500">{w.roles.map(roleName).join(" · ")}</span>
                {w.hireRate && <span className="mt-1 inline-block rounded-full bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">{w.hireRate}</span>}
                <Link href="/writers/find" className="mt-2 block rounded-full border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold py-1">Invite to a song</Link>
              </li>
            ))}</ul>
          )}
        </section>
      </main>

      <aside className="col-span-12 lg:col-span-3 space-y-4 min-w-0" aria-label="About the Writers Room">
        <section className={`${card} p-4`}>
          <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500">How the Writers Room works</h2>
          {["Start a song room and invite co-writers", "Write lyrics, share demos and notes together", "Agree splits. Everyone signs the split sheet in GRID", "Sign a co-writing agreement from our templates", "License it on GRID. Each writer is paid their share automatically"].map((x, i) => (
            <p key={x} className="mt-2 text-sm text-gray-800 dark:text-gray-200 flex gap-2"><span className="w-5 h-5 shrink-0 rounded-full bg-emerald-600 text-white text-[10px] font-bold grid place-items-center">{i + 1}</span>{x}</p>
          ))}
        </section>
        {d && (d.earnedPence ?? 0) + (d.sales ?? 0) > 0 && (
          <section className={`${card} p-4`} data-testid="writers-earnings">
            <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500">Your songwriting earnings</h2>
            <b className="block text-2xl mt-1 text-gray-900 dark:text-white">{gbp(d.earnedPence ?? 0)}</b>
            <span className="text-xs text-gray-500">Your share of {d.sales} licence{d.sales === 1 ? "" : "s"} sold on GRID</span>
            <Link href="/earnings" className="mt-2 block text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See earnings →</Link>
          </section>
        )}
        <WriterProfileCard compact />
        {d && d.tier === "free" && (
          <section className={`${card} p-4`} data-testid="writers-pro">
            <span className="text-[10px] font-bold uppercase bg-amber-100 text-amber-800 rounded px-1.5 py-0.5">Pro</span>
            <p className="mt-2 font-bold text-gray-900 dark:text-white flex items-center gap-1"><Crown className="w-4 h-4 text-amber-500" aria-hidden="true" />Writers Room Pro</p>
            {[`Unlimited songs (Free: ${d.limit ?? 2})`, "Pitch your songs to briefs", "30 new chats a week to find co-writers"].map((x) => <p key={x} className="text-xs mt-1 flex items-center gap-1 text-gray-700 dark:text-gray-300"><Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />{x}</p>)}
            <Link href="/pro" data-cta="writers-pro" className="mt-3 block text-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-1.5">See plans</Link>
          </section>
        )}
        {rail}
      </aside>

      {creating && (
        <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="new-song-title">
          <form onSubmit={create} className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-5 space-y-3" data-testid="new-song-form">
            <div className="flex items-center justify-between"><h2 id="new-song-title" className="text-lg font-bold text-gray-900 dark:text-white">Start a song</h2><button type="button" onClick={() => setCreating(false)} aria-label="Close" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button></div>
            {atLimit ? (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 p-4 text-sm">
                <p className="font-bold text-amber-900 dark:text-amber-200">You&apos;re running {d!.owned} of {d!.limit} free songs.</p>
                <p className="text-amber-800 dark:text-amber-300 mt-1">Go Pro for unlimited songs, or finish an older one first.</p>
                <Link href="/pro" className="mt-3 inline-block rounded-full bg-emerald-600 text-white text-sm font-bold px-4 py-2">Go Pro</Link>
              </div>
            ) : (
              <>
                <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Working title<input required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2" placeholder="e.g. Midnight in Peckham" /></label>
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Genre<input maxLength={40} value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-2" /></label>
                  <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">BPM<input inputMode="numeric" maxLength={3} value={form.bpm} onChange={(e) => setForm({ ...form, bpm: e.target.value.replace(/\D/g, "") })} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-2" /></label>
                  <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Key<input maxLength={12} value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-2" placeholder="A minor" /></label>
                </div>
                <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Your role<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2">{WRITER_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
                {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
                <button type="submit" disabled={busy === "create"} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-60">{busy === "create" ? "Starting…" : "Start the song room"}</button>
              </>
            )}
          </form>
        </div>
      )}
    </>
  );
}
