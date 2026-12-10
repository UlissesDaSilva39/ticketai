"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgePoundSterling, Check, Crown, FileSignature, HandCoins, Layers, Music2, PenLine, Plus, SlidersHorizontal, Users, X } from "lucide-react";
import { STAGES, WRITER_ROLES, roleName, stageIndex } from "@/lib/writers/core";
import { METERS, WANTABLE, partShort } from "@/lib/compose/core";
import { Face, Faces, type Who } from "@/components/writers/Avatars";
import WriterProfileCard from "@/components/writers/WriterProfileCard";

type Track = { id: string; title: string; genre: string | null; bpm: number | null; key: string | null; meter: number; stage: string; mine: boolean; invited: boolean; invitedBy: string | null; inviteRole: string | null; writers: Who[]; parts: string[]; wanted: string[]; sheet: { status: string; signed: number; total: number; needsMe: boolean } | null };
type Data = { ready: boolean; tracks: Track[]; invites: Track[]; limit: number | null; owned: number; tier: string };

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const field = "mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-2";
const GRADS = ["from-sky-400 to-indigo-700", "from-amber-400 to-rose-600", "from-emerald-400 to-emerald-800", "from-fuchsia-400 to-purple-800", "from-orange-300 to-red-700"];
const grad = (id: string) => GRADS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADS.length];
const STAGE_LABEL: Record<string, string> = { writing: "Composing" };

function nextStep(s: Track): { label: string; href: string; main: boolean } {
  const base = `/compose/${s.id}`;
  if (s.sheet?.needsMe) return { label: "Sign split sheet", href: `${base}?tab=splits`, main: true };
  if (s.parts.length === 0) return { label: "Add the first part", href: base, main: true };
  if (s.writers.length < 2) return { label: "Invite a composer", href: `${base}?invite=1`, main: false };
  if (!s.sheet) return { label: "Agree splits", href: `${base}?tab=splits`, main: true };
  if (s.sheet.status !== "signed") return { label: "See split sheet", href: `${base}?tab=splits`, main: false };
  return { label: "License it", href: `${base}?tab=license`, main: true };
}

export default function ComposeHub({ rail }: { rail: React.ReactNode }) {
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: "", genre: "", bpm: "120", key: "", meter: 4, role: "composer", wanted: [] as string[] });
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [composers, setComposers] = useState<{ id: string; name: string; avatar: string | null; roles: string[]; hireRate: string | null }[]>([]);

  const load = useCallback(async () => {
    const r = await fetch("/api/compose", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json()); else setD({ ready: false, tracks: [], invites: [], limit: null, owned: 0, tier: "free" });
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    let live = true;
    fetch("/api/writers/find?limit=3", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((x) => live && setComposers(x?.writers ?? [])).catch(() => undefined);
    return () => { live = false; };
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy("create"); setErr("");
    const r = await fetch("/api/compose", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, bpm: Number(form.bpm) }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (r?.ok && j.id) return router.push(`/compose/${j.id}`);
    setErr(j.error || "Couldn't start the track.");
  }
  async function respond(id: string, action: "accept" | "decline") {
    setBusy(id);
    await fetch(`/api/writers/${id}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    setBusy("");
    if (action === "accept") router.push(`/compose/${id}`); else void load();
  }
  const atLimit = !!d && d.limit !== null && d.owned >= d.limit;
  const open = () => { setErr(""); setCreating(true); };

  return (
    <>
      <main className="col-span-12 lg:col-span-6 space-y-4 min-w-0">
        <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="compose-hero">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">GRID Compose Room</p>
          <h1 className="text-2xl font-bold mt-1">Make the music together. Split fairly. Get paid.</h1>
          <p className="text-emerald-50/90 mt-2 text-sm">For melodists, arrangers, session players and producers: swap melodies, chord progressions and accompaniment parts, build the track layer by layer, then split, sign and license it in GRID.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={open} data-testid="start-track" className="px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1"><Plus className="w-4 h-4" aria-hidden="true" />Start a track</button>
            <Link href="/writers/find" className="px-5 py-2.5 rounded-full font-bold border-2 border-white/70 hover:bg-white/10 inline-flex items-center gap-1"><Users className="w-4 h-4" aria-hidden="true" />Find composers</Link>
            <Link href="/licensing/new" className="px-5 py-2.5 rounded-full font-bold bg-emerald-400 text-emerald-950 hover:bg-emerald-300 inline-flex items-center gap-1"><BadgePoundSterling className="w-4 h-4" aria-hidden="true" />Sell my music</Link>
            <Link href="/compose/library" className="px-5 py-2.5 rounded-full font-bold border-2 border-white/70 hover:bg-white/10 inline-flex items-center gap-1" data-testid="hub-library"><Layers className="w-4 h-4" aria-hidden="true" />Parts library</Link>
            <Link href="/compose/wanted" className="px-5 py-2.5 rounded-full font-bold border-2 border-white/70 hover:bg-white/10 inline-flex items-center gap-1" data-testid="hub-wanted"><HandCoins className="w-4 h-4" aria-hidden="true" />Parts wanted</Link>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2 text-center text-[11px]">
            {([[Plus, "Create"], [Layers, "Exchange"], [SlidersHorizontal, "Arrange"], [FileSignature, "Sign & license"]] as const).map(([Icon, l], i) => <div key={l} className="rounded-lg bg-white/10 py-2"><Icon className="w-4 h-4 mx-auto" aria-hidden="true" /><b className="block mt-1">{i + 1}. {l}</b></div>)}
          </div>
        </section>

        {d && !d.ready && <p className={`${card} p-4 text-sm text-gray-600`} role="status">The Compose Room is being set up. Check back soon.</p>}

        {d && d.invites.length > 0 && (
          <section className={`${card} p-4 border-emerald-300`} data-testid="compose-invites">
            <h2 className="font-bold text-gray-900 dark:text-white">Invitations to compose</h2>
            {d.invites.map((s) => (
              <div key={s.id} className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3">
                <span className={`w-10 h-10 rounded-lg bg-gradient-to-br ${grad(s.id)} grid place-items-center shrink-0`}><Music2 className="w-5 h-5 text-white" aria-hidden="true" /></span>
                <span className="flex-1 min-w-[10rem] text-sm"><b className="block text-gray-900 dark:text-white">{s.title}</b><span className="text-xs text-gray-600 dark:text-gray-400">{s.invitedBy ?? "A composer"} invited you as {roleName(s.inviteRole ?? "composer").toLowerCase()}</span></span>
                <button type="button" disabled={!!busy} onClick={() => respond(s.id, "accept")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-60"><Check className="w-3.5 h-3.5" aria-hidden="true" />Join track</button>
                <button type="button" disabled={!!busy} onClick={() => respond(s.id, "decline")} className="rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-3 py-1.5 disabled:opacity-60">Decline</button>
              </div>
            ))}
          </section>
        )}

        <section className={`${card} p-4`} data-testid="compose-tracks">
          <div className="flex items-center justify-between"><h2 className="font-bold text-gray-900 dark:text-white">Your tracks</h2>{d?.limit !== null && d && <span className="text-xs text-gray-500">{d.owned} of {d.limit} free tracks</span>}</div>
          {!d ? <div className="mt-3 h-20 rounded-xl bg-gray-50 dark:bg-zinc-800 animate-pulse" /> : d.tracks.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 p-6 text-center">
              <Layers className="w-8 h-8 mx-auto text-emerald-600" aria-hidden="true" />
              <p className="mt-2 font-semibold text-gray-900 dark:text-white">No tracks yet</p>
              <p className="text-sm text-gray-500">Start a track, add a part and invite co-composers to build it with you.</p>
              <button type="button" onClick={open} className="mt-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">Start a track</button>
            </div>
          ) : d.tracks.map((s) => {
            const step = nextStep(s);
            const at = stageIndex(s.stage);
            return (
              <div key={s.id} className="mt-3 rounded-xl border border-gray-100 dark:border-zinc-800 p-3 flex flex-wrap sm:flex-nowrap items-center gap-3" data-testid="track-row">
                <Link href={`/compose/${s.id}`} className={`w-12 h-12 shrink-0 rounded-lg bg-gradient-to-br ${grad(s.id)} grid place-items-center`} aria-label={`Open ${s.title}`}><Music2 className="w-5 h-5 text-white" aria-hidden="true" /></Link>
                <span className="flex-1 min-w-0">
                  <Link href={`/compose/${s.id}`} className="block text-sm font-bold text-gray-900 dark:text-white hover:underline truncate">{s.title}</Link>
                  <span className="flex items-center gap-2 mt-0.5"><Faces people={s.writers} /><span className="text-xs text-gray-500 truncate">{[s.bpm ? `${s.bpm} BPM` : null, s.key, s.genre].filter(Boolean).join(" · ")}</span></span>
                  <span className="mt-1.5 flex flex-wrap gap-1">
                    {s.parts.map((p) => <span key={p} className="rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold px-2 py-0.5 inline-flex items-center gap-0.5"><Check className="w-3 h-3" aria-hidden="true" />{partShort(p)}</span>)}
                    {s.wanted.length > 0 && <span className="rounded-full border border-dashed border-amber-400 text-amber-700 dark:text-amber-400 text-[10px] font-bold px-2 py-0.5">Wanted: {s.wanted.map(partShort).join(", ")}</span>}
                  </span>
                  <span className="mt-2 flex gap-1" aria-label={`Stage: ${STAGE_LABEL[STAGES[at].id] ?? STAGES[at].label}`}>{STAGES.map((st, i) => <span key={st.id} className={`flex-1 h-1.5 rounded-full ${i <= at ? "bg-emerald-500" : "bg-gray-200 dark:bg-zinc-700"}`} title={STAGE_LABEL[st.id] ?? st.label} />)}</span>
                </span>
                <Link href={step.href} className={`rounded-full text-xs font-bold px-3 py-1.5 whitespace-nowrap ${step.main ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "border border-emerald-600 text-emerald-700 dark:text-emerald-400"}`}>{step.label}</Link>
              </div>
            );
          })}
        </section>

        <section className={`${card} p-4`} data-testid="compose-find">
          <div className="flex items-center justify-between"><h2 className="font-bold text-gray-900 dark:text-white">Find composers</h2><Link href="/writers/find" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">See all</Link></div>
          {composers.length === 0 ? <p className="mt-2 text-sm text-gray-500">Melodists, arrangers, session players and producers open to collaborating will show here. <Link href="/writers/find" className="text-emerald-700 font-bold">Browse composers</Link></p> : (
            <ul className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">{composers.map((w) => (
              <li key={w.id} className="rounded-xl border border-gray-200 dark:border-zinc-800 p-3 text-center">
                <span className="mx-auto block w-fit"><Face p={w} size="w-12 h-12 text-xs" /></span>
                <b className="block mt-1 text-sm text-gray-900 dark:text-white">{w.name}</b>
                <span className="block text-[11px] text-gray-500">{w.roles.map(roleName).join(" · ")}</span>
                {w.hireRate && <span className="mt-1 inline-block rounded-full bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">{w.hireRate}</span>}
                <Link href="/writers/find" className="mt-2 block rounded-full border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold py-1">Invite to a track</Link>
              </li>
            ))}</ul>
          )}
        </section>
      </main>

      <aside className="col-span-12 lg:col-span-3 space-y-4 min-w-0" aria-label="About the Compose Room">
        <section className={`${card} p-4`}>
          <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500">How the Compose Room works</h2>
          {["Start a track: tempo, key and genre", "Invite composers, and tick the parts you still need", "Swap parts: melody, chords, bass, drums, strings", "Leave notes on exact bars, and hear all parts together", "Agree splits. Everyone signs the split sheet", "License it on GRID. Everyone is paid their share automatically"].map((x, i) => (
            <p key={x} className="mt-2 text-sm text-gray-800 dark:text-gray-200 flex gap-2"><span className="w-5 h-5 shrink-0 rounded-full bg-emerald-600 text-white text-[10px] font-bold grid place-items-center">{i + 1}</span>{x}</p>
          ))}
        </section>
        <WriterProfileCard compact />
        {d && d.tier === "free" && (
          <section className={`${card} p-4`} data-testid="compose-pro">
            <span className="text-[10px] font-bold uppercase bg-amber-100 text-amber-800 rounded px-1.5 py-0.5">Pro</span>
            <p className="mt-2 font-bold text-gray-900 dark:text-white flex items-center gap-1"><Crown className="w-4 h-4 text-amber-500" aria-hidden="true" />Compose Room Pro</p>
            {[`Unlimited tracks (Free: ${d.limit ?? 2})`, "Unlimited songs in the Writers Room", "30 new chats a week to find composers"].map((x) => <p key={x} className="text-xs mt-1 flex items-center gap-1 text-gray-700 dark:text-gray-300"><Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />{x}</p>)}
            <Link href="/pro" data-cta="compose-pro" className="mt-3 block text-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-1.5">See plans</Link>
          </section>
        )}
        <section className={`${card} p-4 text-sm`}>
          <p className="text-gray-700 dark:text-gray-300 flex gap-2"><PenLine className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" /><span>Writing lyrics too? Use the <Link href="/writers" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Writers Room</Link>: same split sheets, agreements and licensing.</span></p>
        </section>
        {rail}
      </aside>

      {creating && (
        <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="new-track-title">
          <form onSubmit={create} className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-5 space-y-3 max-h-[90vh] overflow-y-auto" data-testid="new-track-form">
            <div className="flex items-center justify-between"><h2 id="new-track-title" className="text-lg font-bold text-gray-900 dark:text-white">Start a track</h2><button type="button" onClick={() => setCreating(false)} aria-label="Close" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button></div>
            {atLimit ? (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 p-4 text-sm">
                <p className="font-bold text-amber-900 dark:text-amber-200">You&apos;re running {d!.owned} of {d!.limit} free tracks.</p>
                <p className="text-amber-800 dark:text-amber-300 mt-1">Go Pro for unlimited tracks, or finish an older one first.</p>
                <Link href="/pro" className="mt-3 inline-block rounded-full bg-emerald-600 text-white text-sm font-bold px-4 py-2">Go Pro</Link>
              </div>
            ) : (
              <>
                <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Working title<input required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} placeholder="e.g. Midnight Drive" data-testid="track-title" /></label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Tempo (BPM)<input required inputMode="numeric" maxLength={3} value={form.bpm} onChange={(e) => setForm({ ...form, bpm: e.target.value.replace(/\D/g, "") })} className={field} data-testid="track-bpm" /></label>
                  <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Beats per bar<select value={form.meter} onChange={(e) => setForm({ ...form, meter: Number(e.target.value) })} className={field}>{METERS.map((m) => <option key={m} value={m}>{m}/4</option>)}</select></label>
                  <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Key<input maxLength={12} value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} className={field} placeholder="A minor" /></label>
                  <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Genre<input maxLength={40} value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} className={field} placeholder="House" /></label>
                </div>
                <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Your role<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={field}>{WRITER_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
                <fieldset><legend className="text-sm font-semibold text-gray-800 dark:text-gray-200">Parts you need (optional)</legend>
                  <div className="mt-1 flex flex-wrap gap-1.5">{WANTABLE.map((w) => { const on = form.wanted.includes(w); return <button key={w} type="button" aria-pressed={on} onClick={() => setForm({ ...form, wanted: on ? form.wanted.filter((x) => x !== w) : [...form.wanted, w] })} className={`rounded-full px-2.5 py-1 text-xs font-semibold border ${on ? "bg-amber-400 border-amber-400 text-zinc-900" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{partShort(w)}</button>; })}</div>
                </fieldset>
                {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
                <button type="submit" disabled={busy === "create"} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-60" data-testid="track-create">{busy === "create" ? "Starting…" : "Start the track"}</button>
              </>
            )}
          </form>
        </div>
      )}
    </>
  );
}
