"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BadgePoundSterling, Check, Clock, Download, FileSignature, History, Lock, MessageSquare, Music2, PenLine, Plus, Search, Share2, Upload, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { WRITER_ROLES, checkShares, roleName, type WriterRole } from "@/lib/writers/core";
import { Face, Faces, type Who } from "@/components/writers/Avatars";
import AgreementsTab, { type AgreementRow } from "./AgreementsTab";
import LicenseTab from "./LicenseTab";
import PartsTab from "@/components/compose/PartsTab";
import { Layers, LayoutDashboard } from "lucide-react";
import RoomOverview from "@/components/compose/RoomOverview";
import SplitHistory from "@/components/writers/SplitHistory";

type Member = Who & { role: string; status: string };
type Share = Who & { role: string; pct: number; pro: string | null; ipi: string | null; signedAt: string | null; typedName: string | null };
type Room = {
  invitedOnly?: boolean; owner?: Who; role?: string | null;
  proposal?: { by: string; myPct: number | null; shares: { id: string; name: string; role: string; pct: number; me: boolean }[]; counter: { pct: number; note: string | null } | null } | null;
  song: { id: string; title: string; genre: string | null; bpm?: number | null; key?: string | null; lyrics?: string; lyricsVersion?: number; stage?: string; createdAt?: string };
  me?: { id: string; isOwner: boolean };
  promises?: { id: string; name: string; pct: number; source: string }[];
  members?: Member[];
  notes?: { id: string; kind: string; body: string; at: string; author: Who | null }[];
  demos?: { id: string; title: string; at: string; by: string | null; url: string | null }[];
  lyricsHistory?: { version: number; at: string; by: string | null }[];
  sheet?: { id: string; version: number; status: string; masterNote: string | null; createdAt: string; lockedAt: string | null; shares: Share[] } | null;
  agreements?: AgreementRow[];
  listing?: { id: string; status: string; artistName: string; prices: { creator: number | null; commercial: number | null; sync: number | null }; sales: number; myEarnedPence: number; totalPence: number; leadId: string } | null;
};
type Tab = "overview" | "lyrics" | "demos" | "parts" | "splits" | "agreements" | "license";

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const input = "rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-1.5 text-sm text-gray-900 dark:text-white";
const when = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };

/** A Writers Room song, or (mode "compose") a Compose Room track: same splits, agreements and licensing, with Parts instead of lyrics. */
export default function SongRoom({ id, mode = "song" }: { id: string; mode?: "song" | "compose" }) {
  const compose = mode === "compose";
  const home = compose ? "/compose" : "/writers";
  const router = useRouter();
  const sp = useSearchParams();
  const [r, setR] = useState<Room | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<Tab>((sp.get("tab") as Tab) || "overview");
  const [inviteOpen, setInviteOpen] = useState(sp.get("invite") === "1");
  const [note, setNote] = useState<{ ok: boolean; text: string; href?: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/writers/${id}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) { setMissing(true); return; }
    setR(await res.json());
  }, [id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  if (missing) return <div className={`${card} p-8 text-center`}><p className="font-bold text-gray-900 dark:text-white">{compose ? "Track" : "Song"} not found</p><p className="text-sm text-gray-500 mt-1">It may have been removed, or you&apos;re not one of its {compose ? "composers" : "writers"}.</p><Link href={home} className="mt-3 inline-block text-sm font-bold text-emerald-700">← {compose ? "Compose Room" : "Writers Room"}</Link></div>;
  if (!r) return <div className={`${card} h-40 animate-pulse`} />;

  if (r.invitedOnly) return <InvitedView r={r} onDone={(accepted) => (accepted ? void load() : router.push(home))} />;

  const writers: Who[] = [r.owner!, ...(r.members ?? []).filter((m) => m.status === "active")].filter(Boolean);
  const flash = (ok: boolean, text: string, href?: string) => { setNote({ ok, text, href }); setTimeout(() => setNote(null), href ? 10000 : 4000); };

  async function share() {
    const res = await fetch(`/api/writers/${id}/share`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    flash(!!res?.ok, res?.ok ? (compose ? "Shared to your feed. Parts stay private." : "Shared to your feed. Lyrics and demos stay private.") : j.error || "Couldn't share.", res?.ok && j.postId ? `/post/${j.postId}` : undefined);
  }

  const TABS: { id: Tab; label: string; Icon: typeof PenLine }[] = [
    { id: "overview", label: "Overview", Icon: LayoutDashboard },
    ...(compose ? [{ id: "parts" as Tab, label: "Parts", Icon: Layers }] : [
      { id: "lyrics" as Tab, label: "Lyrics & notes", Icon: PenLine },
      { id: "demos" as Tab, label: "Demos & stems", Icon: Upload },
    ]),
    { id: "splits", label: "Split sheet", Icon: Check },
    { id: "agreements", label: "Agreements", Icon: FileSignature },
    { id: "license", label: "License & earn", Icon: BadgePoundSterling },
  ];

  return (
    <div className="space-y-4">
      <Link href={home} className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline"><ArrowLeft className="w-4 h-4" aria-hidden="true" />{compose ? "Compose Room" : "Writers Room"}</Link>
      <section className={`${card} p-5 flex flex-wrap items-center gap-4`} data-testid="room-header">
        <span className="w-16 h-16 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-700 grid place-items-center shrink-0"><Music2 className="w-7 h-7 text-white" aria-hidden="true" /></span>
        <span className="flex-1 min-w-[12rem]">
          <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">{compose ? "Track room" : "Song room"}</p>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{r.song.title}</h1>
          <p className="text-sm text-gray-500 flex flex-wrap items-center gap-2">{[r.song.genre, r.song.bpm ? `${r.song.bpm} BPM` : null, r.song.key].filter(Boolean).join(" · ")}<Faces people={writers} max={6} /><span>{writers.length} {compose ? "composer" : "writer"}{writers.length === 1 ? "" : "s"}</span></p>
        </span>
        <span className="flex flex-wrap gap-2">
          <button type="button" onClick={share} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2 inline-flex items-center gap-1 hover:border-emerald-500"><Share2 className="w-4 h-4" aria-hidden="true" />Share to feed</button>
          <button type="button" onClick={() => setInviteOpen(true)} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 inline-flex items-center gap-1"><Plus className="w-4 h-4" aria-hidden="true" />Invite</button>
        </span>
      </section>
      {note && <p role="status" className={`text-sm ${note.ok ? "text-emerald-700" : "text-red-600"}`}>{note.text}{note.href && <> <Link href={note.href} className="font-bold underline" data-testid="see-shared-post">See your post</Link> · <Link href="/home" className="font-bold underline">Open your feed</Link></>}</p>}

      <div className={`${card} px-2 flex gap-1 overflow-x-auto`} role="tablist">
        {TABS.map(({ id: t, label, Icon }) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-3 py-3 text-sm font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border-b-2 ${tab === t ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900"}`}>
            <Icon className="w-4 h-4" aria-hidden="true" />{label}
            {t === "splits" && r.sheet && r.sheet.status !== "signed" && <span className="ml-1 w-2 h-2 rounded-full bg-amber-500" aria-label="needs signatures" />}
            {t === "agreements" && (r.agreements ?? []).some((x) => x.needsMe) && <span className="ml-1 w-2 h-2 rounded-full bg-amber-500" aria-label="needs your signature" />}
            {t === "license" && r.listing?.status === "active" && <span className="ml-1 text-[9px] font-bold uppercase bg-emerald-600 text-white rounded px-1">On sale</span>}
          </button>
        ))}
      </div>

      {tab === "overview" && <RoomOverview songId={id} compose={compose} onOpen={(t) => setTab(t)} onChanged={load} />}
      {tab !== "overview" && <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-8 min-w-0">
          {tab === "parts" && compose && <PartsTab songId={id} meId={r.me!.id} isOwner={!!r.me?.isOwner} onChanged={load} />}
          {tab === "lyrics" && !compose && <Lyrics r={r} onSaved={load} />}
          {tab === "demos" && !compose && <Demos r={r} onSaved={load} />}
          {tab === "splits" && <Splits r={r} writers={writers} onSaved={load} />}
          {tab === "agreements" && <AgreementsTab songId={id} rows={r.agreements ?? []} sheetSigned={r.sheet?.status === "signed"} sheetVersion={r.sheet?.version ?? null} writers={writers} meId={r.me!.id} openId={sp.get("a")} onChanged={load} />}
          {tab === "license" && <LicenseTab songId={id} isLead={!!r.me?.isOwner} leadName={r.owner?.name ?? "The Lead Writer"} stage={r.song.stage ?? "writing"} sheetSigned={r.sheet?.status === "signed"}
            shares={(r.sheet?.shares ?? []).map((x) => ({ id: x.id, name: x.name, pct: x.pct }))}
            agreementSigned={(r.agreements ?? []).some((x) => x.template === "cowrite" && x.status === "signed" && x.sheetVersion === r.sheet?.version && r.sheet?.status === "signed")}
            demos={(r.demos ?? []).map((d) => ({ id: d.id, title: d.title }))} listing={r.listing ?? null} defaultArtist={writers.map((w) => w.name).join(" & ")} onChanged={load} recordingHint={compose ? "A full mix is uploaded in Parts" : undefined} />}
        </div>
        <aside className="col-span-12 lg:col-span-4 space-y-4 min-w-0">
          <Notes r={r} onSaved={load} compose={compose} />
          <WritersList r={r} onInvite={() => setInviteOpen(true)} compose={compose} />
        </aside>
      </div>}

      {inviteOpen && <InviteDialog id={id} compose={compose} onClose={() => setInviteOpen(false)} onSent={() => { setInviteOpen(false); flash(true, "Invite sent. They'll get a notification."); void load(); }} />}
    </div>
  );
}

function InvitedView({ r, onDone }: { r: Room; onDone: (accepted: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<"accept" | "counter" | null>(null);
  const [typed, setTyped] = useState("");
  const [agree, setAgree] = useState(false);
  const [want, setWant] = useState("");
  const [why, setWhy] = useState("");
  const [sent, setSent] = useState(!!r.proposal?.counter);
  const p = r.proposal ?? null;
  async function go(action: "accept" | "decline" | "counter") {
    setBusy(true); setErr("");
    const body = action === "decline" ? { action } : action === "counter" ? { action, pct: Number(want), note: why, typedName: typed, agree } : { action, typedName: typed, agree };
    const res = await fetch(`/api/writers/${r.song.id}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) return setErr(j.error || "Couldn't do that. Try again.");
    if (action === "counter") { setSent(true); setMode(null); return; }
    onDone(action === "accept");
  }
  const others = (p?.shares ?? []).filter((x) => !x.me);
  const signBox = (
    <div className="mt-3 text-left space-y-2">
      <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Type your full name to sign<input value={typed} onChange={(e) => setTyped(e.target.value)} className={`${input} mt-1 w-full`} aria-label="Your full name" /></label>
      <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />{mode === "counter" ? "If they agree to my %, this is my signature on the split." : `I agree to ${p?.myPct}% of the song on this split, and this is my signature.`}</label>
    </div>
  );
  return (
    <div className={`${card} p-8 text-center max-w-lg mx-auto`} data-testid="invited-view">
      <Music2 className="w-10 h-10 mx-auto text-emerald-600" aria-hidden="true" />
      {p ? (
        <>
          <p className="mt-2 text-xs font-bold uppercase text-emerald-700">Invitation</p>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">{p.by} invited you to co-write “{r.song.title}” as {roleName(r.role ?? "composer").toLowerCase()}, for {p.myPct}% of the song.</h1>
          {others.length > 0 && <p className="mt-1 text-sm text-gray-500">You&apos;d share with {others.map((x) => `${x.name} (${x.pct}%)`).join(", ")}.</p>}
          {sent ? (
            <p role="status" className="mt-4 rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 text-sm text-gray-700 dark:text-gray-300" data-testid="counter-sent">You suggested {r.proposal?.counter?.pct ?? want}%. {p.by} can accept it or keep their offer; you&apos;ll get a notification.</p>
          ) : mode === "accept" ? (
            <>{signBox}<div className="mt-3 flex justify-center gap-2"><button type="button" disabled={busy} onClick={() => go("accept")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 disabled:opacity-60">Sign and join</button><button type="button" onClick={() => setMode(null)} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-5 py-2">Back</button></div></>
          ) : mode === "counter" ? (
            <>
              <div className="mt-3 text-left space-y-2">
                <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">The share you&apos;d accept (%)<input value={want} onChange={(e) => setWant(e.target.value)} inputMode="decimal" className={`${input} mt-1 w-full`} aria-label="Suggested share" /></label>
                <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Why (optional)<input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} placeholder="For example: I wrote the whole hook." className={`${input} mt-1 w-full`} aria-label="Why" /></label>
              </div>
              {signBox}
              <div className="mt-3 flex justify-center gap-2"><button type="button" disabled={busy || !want} onClick={() => go("counter")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 disabled:opacity-60">Send suggestion</button><button type="button" onClick={() => setMode(null)} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-5 py-2">Back</button></div>
            </>
          ) : (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" disabled={busy} onClick={() => setMode("accept")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 inline-flex items-center gap-1 disabled:opacity-60"><Check className="w-4 h-4" aria-hidden="true" />Accept and sign {p.myPct}%</button>
              <button type="button" disabled={busy} onClick={() => setMode("counter")} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-5 py-2">Suggest another %</button>
              <button type="button" disabled={busy} onClick={() => go("decline")} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-5 py-2 inline-flex items-center gap-1"><X className="w-4 h-4" aria-hidden="true" />Decline</button>
            </div>
          )}
        </>
      ) : (
        <>
          <h1 className="mt-2 text-xl font-bold text-gray-900 dark:text-white">{r.owner?.name ?? "A writer"} invited you to co-write “{r.song.title}”</h1>
          <p className="mt-1 text-sm text-gray-500">As {roleName(r.role ?? "composer").toLowerCase()}. Join to see the lyrics, demos and split sheet.</p>
          <div className="mt-4 flex justify-center gap-2">
            <button type="button" disabled={busy} onClick={() => go("accept")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 disabled:opacity-60">Join song</button>
            <button type="button" disabled={busy} onClick={() => go("decline")} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-5 py-2 disabled:opacity-60">Decline</button>
          </div>
        </>
      )}
      {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
    </div>
  );
}

function Lyrics({ r, onSaved }: { r: Room; onSaved: () => void }) {
  const [text, setText] = useState(r.song.lyrics ?? "");
  const [base, setBase] = useState(r.song.lyricsVersion ?? 0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = text !== (r.song.lyrics ?? "") || base !== (r.song.lyricsVersion ?? 0);
  async function save() {
    setBusy(true); setMsg(null);
    const res = await fetch(`/api/writers/${r.song.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lyrics: text, baseVersion: base }) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (res?.ok) { setBase(j.version); setMsg({ ok: true, text: `Saved as version ${j.version}.` }); onSaved(); }
    else setMsg({ ok: false, text: j.error || "Couldn't save." });
  }
  return (
    <section className={`${card} p-5`} data-testid="lyrics">
      <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-lg text-gray-900 dark:text-white">Lyrics</h2><span className="text-xs text-gray-500">Version {base}</span></div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={20000} rows={16} aria-label="Lyrics" placeholder={"[Verse 1]\n…\n\n[Chorus]\n…"} className="mt-3 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-3 font-mono text-sm text-gray-900 dark:text-white" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={busy || !dirty} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 disabled:opacity-50">{busy ? "Saving…" : "Save new version"}</button>
        {msg && <span role="status" className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</span>}
      </div>
      {(r.lyricsHistory ?? []).length > 0 && (
        <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold text-gray-700 dark:text-gray-300 inline-flex items-center gap-1"><History className="w-4 h-4" aria-hidden="true" />Version history</summary>
          <ul className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-400">{r.lyricsHistory!.map((h) => <li key={h.version}>v{h.version} · {h.by ?? "A writer"} · {new Date(h.at).toLocaleString("en-GB")}</li>)}</ul>
        </details>
      )}
    </section>
  );
}

function Demos({ r, onSaved }: { r: Room; onSaved: () => void }) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function upload(file: File) {
    setBusy(true); setMsg(null);
    const res = await fetch(`/api/writers/${r.song.id}/demo-url`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentType: file.type, size: file.size }) }).catch(() => null);
    const t = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) { setBusy(false); return setMsg({ ok: false, text: t.error || "Couldn't start the upload." }); }
    const { error } = await createClient().storage.from(t.bucket).uploadToSignedUrl(t.path, t.token, file, { contentType: file.type });
    if (error) { setBusy(false); return setMsg({ ok: false, text: "The upload failed. Try again." }); }
    const save = await fetch(`/api/writers/${r.song.id}/demos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim() || file.name.replace(/\.[^.]+$/, ""), path: t.path }) }).catch(() => null);
    setBusy(false);
    if (save?.ok) { setTitle(""); setMsg({ ok: true, text: "Demo uploaded. Only writers in this song can play it." }); onSaved(); }
    else setMsg({ ok: false, text: "Couldn't save the demo." });
  }
  return (
    <section className={`${card} p-5`} data-testid="demos">
      <h2 className="font-bold text-lg text-gray-900 dark:text-white">Demos &amp; stems</h2>
      <p className="text-sm text-gray-500">Private to the writers of this song. MP3, WAV, M4A, AAC, OGG or FLAC, up to 50 MB.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Name, e.g. Demo v4 (piano + vocal)" aria-label="Demo name" className={`${input} flex-1 min-w-[12rem]`} />
        <label className={`rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 inline-flex items-center gap-1 cursor-pointer ${busy ? "opacity-60 pointer-events-none" : ""}`}>
          <Upload className="w-4 h-4" aria-hidden="true" />{busy ? "Uploading…" : "Upload audio"}
          <input type="file" accept="audio/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
        </label>
      </div>
      {msg && <p role="status" className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
      <ul className="mt-4 space-y-2">
        {(r.demos ?? []).length === 0 && <li className="text-sm text-gray-500">No demos yet.</li>}
        {(r.demos ?? []).map((d) => (
          <li key={d.id} className="rounded-lg border border-gray-100 dark:border-zinc-800 p-3">
            <p className="text-sm"><b className="text-gray-900 dark:text-white">{d.title}</b> <span className="text-xs text-gray-500">· {d.by ?? "A writer"} · {when(d.at)}</span></p>
            {d.url ? <audio controls preload="none" src={d.url} className="mt-2 w-full" /> : <p className="text-xs text-gray-500 mt-1">Not available right now.</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

type Row = { userId: string; name: string; role: WriterRole; pct: string; pro: string; ipi: string };
const p0 = (ps: { source: string }[]) => (ps.some((p) => p.source === "wanted") ? "These came with parts you bought or picked, so they can't be lowered." : "These came with parts you used from the library, so they can't be lowered.");

function Splits({ r, writers, onSaved }: { r: Room; writers: Who[]; onSaved: () => void }) {
  const sheet = r.sheet ?? null;
  const memberRole = (id: string): WriterRole => ((r.members ?? []).find((m) => m.id === id)?.role as WriterRole) ?? "composer";
  const initial = useMemo<Row[]>(() => {
    if (sheet) return sheet.shares.map((s) => ({ userId: s.id, name: s.name, role: s.role as WriterRole, pct: String(s.pct), pro: s.pro ?? "", ipi: s.ipi ?? "" }));
    // Composers who joined through the parts library start at their agreed share; the rest is split evenly.
    const promised = new Map<string, number>();
    for (const p of r.promises ?? []) promised.set(p.id, (promised.get(p.id) ?? 0) + p.pct);
    const free = writers.filter((w) => !promised.has(w.id));
    const left = 100 - [...promised.values()].reduce((t, n) => t + n, 0);
    if (promised.size && free.length && left > 0) {
      const even = Math.floor((left * 100) / free.length) / 100;
      return writers.map((w) => ({ userId: w.id, name: w.name, role: memberRole(w.id), pct: promised.has(w.id) ? String(promised.get(w.id)) : (w.id === free[0].id ? (left - even * (free.length - 1)).toFixed(2) : even.toFixed(2)), pro: "PRS", ipi: "" }));
    }
    const even = Math.floor(10000 / writers.length) / 100;
    return writers.map((w, i) => ({ userId: w.id, name: w.name, role: memberRole(w.id), pct: String(i === 0 ? (100 - even * (writers.length - 1)).toFixed(2) : even.toFixed(2)), pro: "PRS", ipi: "" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet?.id, writers.length]);
  const [editing, setEditing] = useState(!sheet);
  const [rows, setRows] = useState<Row[]>(initial);
  const [master, setMaster] = useState(sheet?.masterNote ?? "");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [typed, setTyped] = useState("");
  const [agree, setAgree] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [teasers, setTeasers] = useState(true);

  const mine = sheet?.shares.find((s) => s.id === r.me?.id);
  const signedCount = sheet?.shares.filter((s) => s.signedAt).length ?? 0;
  const total = rows.reduce((t, x) => t + Math.round((Number(x.pct) || 0) * 100), 0) / 100;
  const missingWriters = writers.filter((w) => !rows.some((x) => x.userId === w.id));
  const promises = r.promises ?? [];
  const unkept = sheet ? promises.filter((p) => (sheet.shares.find((s) => s.id === p.id)?.pct ?? 0) < p.pct) : [];
  const agreed = promises.length > 0 && (
    <div className="mt-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 p-3 text-sm text-emerald-900 dark:text-emerald-200" data-testid="split-promises">
      <b>Agreed in the Compose Room:</b> {promises.map((p) => `${p.name} at least ${p.pct}%`).join(", ")}. {p0(promises)}
    </div>
  );

  async function propose() {
    const shares = rows.map((x) => ({ userId: x.userId, role: x.role, pct: Number(x.pct), pro: x.pro.trim() || null, ipi: x.ipi.replace(/\s/g, "") || null }));
    const problem = checkShares(shares);
    if (problem) return setMsg({ ok: false, text: problem });
    setBusy("propose"); setMsg(null);
    const res = await fetch(`/api/writers/${r.song.id}/splits`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shares, masterNote: master }) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy("");
    if (res?.ok) { setEditing(false); setMsg({ ok: true, text: `Version ${j.version} sent to everyone to sign.` }); onSaved(); }
    else setMsg({ ok: false, text: j.error || "Couldn't save." });
  }
  async function sign() {
    if (!sheet) return;
    setBusy("sign"); setMsg(null);
    const res = await fetch(`/api/writers/${r.song.id}/splits/sign`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sheetId: sheet.id, typedName: typed, agree }) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy("");
    // Asked once when signing: may short teasers of this song be shared on social media?
    if (res?.ok) await fetch(`/api/writers/${r.song.id}/teasers`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ allow: teasers }) }).catch(() => null);
    if (res?.ok) { setMsg({ ok: true, text: j.allSigned ? "Everyone has signed. The split sheet is locked." : "Signed. Waiting for the others." }); onSaved(); }
    else setMsg({ ok: false, text: j.error || "Couldn't sign." });
  }
  async function remind() {
    setBusy("remind");
    const res = await fetch(`/api/writers/${r.song.id}/splits/remind`, { method: "POST" }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy("");
    setMsg({ ok: !!res?.ok, text: res?.ok ? `Reminder sent to ${j.reminded} writer${j.reminded === 1 ? "" : "s"}.` : j.error || "Couldn't send a reminder." });
  }

  if (editing) return (
    <section className={`${card} p-5`} data-testid="split-editor">
      <h2 className="font-bold text-lg text-gray-900 dark:text-white">{sheet ? `Propose a change (version ${sheet.version + 1})` : "Agree the splits"}</h2>
      <p className="text-sm text-gray-500">Who wrote what. Shares must add up to 100%. Everyone named will be asked to sign, and nothing is final until they all have.</p>
      {agreed}
      <div className="mt-4 space-y-2">
        {rows.map((x, i) => (
          <div key={x.userId} className="grid grid-cols-12 gap-2 items-center rounded-lg border border-gray-100 dark:border-zinc-800 p-2">
            <span className="col-span-12 sm:col-span-3 text-sm font-bold text-gray-900 dark:text-white truncate">{x.name}</span>
            <select aria-label={`${x.name} role`} value={x.role} onChange={(e) => setRows(rows.map((y, j) => (j === i ? { ...y, role: e.target.value as WriterRole } : y)))} className={`${input} col-span-4 sm:col-span-2`}>{WRITER_ROLES.map((ro) => <option key={ro.id} value={ro.id}>{ro.label}</option>)}</select>
            <label className="col-span-3 sm:col-span-2 flex items-center gap-1"><input aria-label={`${x.name} share`} inputMode="decimal" value={x.pct} onChange={(e) => setRows(rows.map((y, j) => (j === i ? { ...y, pct: e.target.value.replace(/[^0-9.]/g, "") } : y)))} className={`${input} w-full text-right`} /><span className="text-sm">%</span></label>
            <input aria-label={`${x.name} society`} value={x.pro} maxLength={40} placeholder="Society (PRS)" onChange={(e) => setRows(rows.map((y, j) => (j === i ? { ...y, pro: e.target.value } : y)))} className={`${input} col-span-5 sm:col-span-2`} />
            <input aria-label={`${x.name} IPI`} value={x.ipi} maxLength={11} inputMode="numeric" placeholder="IPI (optional)" onChange={(e) => setRows(rows.map((y, j) => (j === i ? { ...y, ipi: e.target.value.replace(/\D/g, "") } : y)))} className={`${input} col-span-10 sm:col-span-2`} />
            <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} disabled={rows.length < 2} aria-label={`Remove ${x.name}`} className="col-span-2 sm:col-span-1 text-gray-400 hover:text-red-600 disabled:opacity-30 justify-self-end"><X className="w-4 h-4" /></button>
          </div>
        ))}
        {missingWriters.map((w) => <button key={w.id} type="button" onClick={() => setRows([...rows, { userId: w.id, name: w.name, role: memberRole(w.id), pct: "0", pro: "PRS", ipi: "" }])} className="text-xs font-bold text-emerald-700">+ Add {w.name}</button>)}
      </div>
      <p className={`mt-2 text-sm font-bold ${Math.abs(total - 100) < 0.001 ? "text-emerald-700" : "text-red-600"}`} data-testid="split-total">Total: {total.toFixed(2)}%{Math.abs(total - 100) < 0.001 ? " ✓" : " (must be 100%)"}</p>
      <label className="mt-4 block text-sm font-semibold text-gray-800 dark:text-gray-200">Recording (master): who owns it?<input value={master} onChange={(e) => setMaster(e.target.value)} maxLength={300} placeholder="e.g. Kai Turner 100%, produced and paid for the recording" className={`${input} mt-1 w-full`} /></label>
      {msg && <p role="alert" className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={propose} disabled={!!busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 disabled:opacity-60">{busy === "propose" ? "Sending…" : "Send to everyone to sign"}</button>
        {sheet && <button type="button" onClick={() => { setRows(initial); setEditing(false); setMsg(null); }} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2">Cancel</button>}
      </div>
    </section>
  );

  return (
    <section className={`${card} p-5`} data-testid="split-sheet">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="font-bold text-lg text-gray-900 dark:text-white">Split sheet <span className="text-sm font-normal text-gray-500">· version {sheet!.version}</span></h2>
        <button type="button" onClick={() => setHistoryOpen(true)} className="ml-auto text-xs font-bold text-gray-600 dark:text-gray-400 hover:text-emerald-700 inline-flex items-center gap-1" data-testid="split-history-btn"><History className="w-3.5 h-3.5" aria-hidden="true" />History</button>
        {historyOpen && <SplitHistory songId={r.song.id} onClose={() => setHistoryOpen(false)} />}
        <span className={`text-xs font-bold rounded-full px-2 py-0.5 ${sheet!.status === "signed" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{sheet!.status === "signed" ? "Signed by everyone" : `${signedCount} of ${sheet!.shares.length} signed`}</span>
      </div>
      <p className="text-sm text-gray-500">Who wrote what, agreed before release. This is what PRS for Music and other societies ask for.</p>
      {unkept.length > 0 && <div className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-200" role="status" data-testid="split-update-needed"><b>Update the split sheet:</b> {unkept.map((p) => `${p.name} joined with ${p.pct}%`).join(", ")}. Propose a new version so everyone is paid correctly when the track earns.</div>}
      <p className="mt-4 text-xs font-bold uppercase text-gray-500">Song (composition &amp; lyrics)</p>
      {sheet!.shares.map((s) => (
        <div key={s.id} className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-gray-100 dark:border-zinc-800 p-2.5" data-testid="share-row">
          <Face p={s} size="w-9 h-9 text-xs" />
          <span className="flex-1 min-w-[8rem] text-sm"><b className="block text-gray-900 dark:text-white">{s.name}</b><span className="text-xs text-gray-500">{roleName(s.role)}{s.pro ? ` · ${s.pro}` : ""}{s.ipi ? ` · IPI ${s.ipi}` : ""}</span></span>
          <b className="text-lg w-20 text-right text-gray-900 dark:text-white">{Number(s.pct).toFixed(s.pct % 1 ? 2 : 0)}%</b>
          <span className={`w-32 text-right text-xs font-bold inline-flex items-center justify-end gap-1 ${s.signedAt ? "text-emerald-700" : "text-amber-700"}`}>{s.signedAt ? <><Check className="w-4 h-4" aria-hidden="true" />Signed {new Date(s.signedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</> : <><Clock className="w-4 h-4" aria-hidden="true" />Waiting</>}</span>
        </div>
      ))}
      <p className="mt-4 text-xs font-bold uppercase text-gray-500">Recording (master)</p>
      <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">{sheet!.masterNote || "Not recorded on this sheet."}</p>

      {mine && !mine.signedAt && sheet!.status !== "signed" && (
        <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-900/20 p-4" data-testid="sign-box">
          <p className="text-sm font-bold text-gray-900 dark:text-white">Sign version {sheet!.version}: your share is {mine.pct}% as {roleName(mine.role).toLowerCase()}</p>
          <label className="mt-2 flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />I agree these are the correct shares for this song, and I&apos;ll register it with my society using these exact shares.</label>
          <label className="mt-1 flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300" data-testid="allow-teasers"><input type="checkbox" checked={teasers} onChange={(e) => setTeasers(e.target.checked)} className="mt-1" />Allow any writer on this split to share up to 30 seconds of it on social media (you can change this later).</label>
          <div className="mt-2 flex flex-wrap gap-2"><input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={120} placeholder="Type your full name" aria-label="Type your full name to sign" className={`${input} flex-1 min-w-[12rem]`} /><button type="button" onClick={sign} disabled={!!busy || !agree || typed.trim().length < 2} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 disabled:opacity-50">{busy === "sign" ? "Signing…" : "Sign split sheet"}</button></div>
        </div>
      )}
      {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {sheet!.status !== "signed" && <button type="button" onClick={remind} disabled={!!busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 disabled:opacity-60">Remind the others</button>}
        <a href={`/api/writers/${r.song.id}/splits/pdf`} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2 inline-flex items-center gap-1 hover:border-emerald-500"><Download className="w-4 h-4" aria-hidden="true" />Download PDF</a>
        <button type="button" onClick={() => { setRows(initial); setEditing(true); setMsg(null); }} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2 hover:border-emerald-500">Propose a change</button>
      </div>
      <p className="mt-3 text-xs text-gray-500 flex items-center gap-1"><Lock className="w-3.5 h-3.5" aria-hidden="true" />Once everyone signs, the sheet is locked. A change needs everyone to sign again, and every version is kept.</p>
    </section>
  );
}

function Notes({ r, onSaved, compose = false }: { r: Room; onSaved: () => void; compose?: boolean }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function post(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    const res = await fetch(`/api/writers/${r.song.id}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: text }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) { setText(""); onSaved(); }
  }
  return (
    <section className={`${card} p-4`} data-testid="room-notes">
      <h2 className="font-bold text-gray-900 dark:text-white inline-flex items-center gap-1.5"><MessageSquare className="w-4 h-4 text-emerald-600" aria-hidden="true" />Notes &amp; activity</h2>
      <form onSubmit={post} className="mt-2 flex gap-2"><input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder={compose ? "Leave a note for your co-composers" : "Leave a note for your co-writers"} aria-label="Note" className={`${input} flex-1`} /><button type="submit" disabled={busy || !text.trim()} className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 disabled:opacity-50">Post</button></form>
      <ul className="mt-3 space-y-2 max-h-96 overflow-y-auto">
        {(r.notes ?? []).map((n) => (
          <li key={n.id} className={`text-sm ${n.kind === "note" ? "rounded-lg bg-gray-50 dark:bg-zinc-800 p-2" : "text-gray-600 dark:text-gray-400"}`}>
            <b className="text-gray-900 dark:text-white">{n.author?.name ?? "GRID"}</b> {n.kind === "note" ? <span className="block text-gray-800 dark:text-gray-200 whitespace-pre-wrap">{n.body}</span> : n.body} <span className="text-xs text-gray-400">· {when(n.at)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function WritersList({ r, onInvite, compose = false }: { r: Room; onInvite: () => void; compose?: boolean }) {
  return (
    <section className={`${card} p-4`} data-testid="room-writers">
      <h2 className="font-bold text-gray-900 dark:text-white">{compose ? "Composers" : "Writers"}</h2>
      <ul className="mt-2 space-y-2">
        {r.owner && <li className="flex items-center gap-2 text-sm"><Face p={r.owner} size="w-8 h-8 text-[10px]" /><span className="flex-1"><b className="text-gray-900 dark:text-white">{r.owner.name}</b><span className="block text-xs text-gray-500">{compose ? "Started the track" : "Started the song"}</span></span></li>}
        {(r.members ?? []).map((m) => (
          <li key={m.id} className="flex items-center gap-2 text-sm"><Face p={m} size="w-8 h-8 text-[10px]" /><span className="flex-1"><b className="text-gray-900 dark:text-white">{m.name}</b><span className="block text-xs text-gray-500">{roleName(m.role)}{m.status === "invited" ? " · invited" : ""}</span></span></li>
        ))}
      </ul>
      <button type="button" onClick={onInvite} className="mt-3 w-full rounded-full border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 text-sm font-bold py-1.5">+ Invite a {compose ? "co-composer" : "co-writer"}</button>
    </section>
  );
}

function InviteDialog({ id, onClose, onSent, compose = false }: { id: string; onClose: () => void; onSent: () => void; compose?: boolean }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<(Who & { sub: string })[]>([]);
  const [role, setRole] = useState<WriterRole>("lyricist");
  const [pct, setPct] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      fetch(`/api/writers/people?q=${encodeURIComponent(q.trim())}`).then((x) => (x.ok ? x.json() : { people: [] })).then((d) => setFound(d.people ?? [])).catch(() => undefined);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  async function invite(userId: string) {
    setBusy(userId); setErr("");
    const res = await fetch(`/api/writers/${id}/invite`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, role, ...(pct.trim() ? { pct: Number(pct) } : {}) }) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setBusy("");
    if (res?.ok) onSent(); else setErr(j.error || "Couldn't send the invite.");
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="invite-title">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-5" data-testid="invite-dialog">
        <div className="flex items-center justify-between"><h2 id="invite-title" className="text-lg font-bold text-gray-900 dark:text-white">Invite a {compose ? "co-composer" : "co-writer"}</h2><button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button></div>
        <label className="mt-3 block text-sm font-semibold text-gray-800 dark:text-gray-200">Their role<select value={role} onChange={(e) => setRole(e.target.value as WriterRole)} className={`${input} mt-1 w-full`}>{WRITER_ROLES.map((ro) => <option key={ro.id} value={ro.id}>{ro.label}</option>)}</select></label>
        <label className="mt-3 block text-sm font-semibold text-gray-800 dark:text-gray-200">Proposed share of the song (%, optional)<input value={pct} onChange={(e) => setPct(e.target.value)} inputMode="decimal" placeholder="For example 30" className={`${input} mt-1 w-full`} data-testid="invite-pct" /><span className="block text-xs font-normal text-gray-500 mt-1">It comes out of your share. They accept it (that&apos;s their signature), suggest another %, or decline. Nothing changes until they accept.</span></label>
        <label className="mt-3 flex items-center gap-2 rounded-full bg-gray-100 dark:bg-zinc-800 px-3 py-2 text-sm"><Search className="w-4 h-4 text-gray-500" aria-hidden="true" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search GRID members by name" aria-label="Search GRID members" className="w-full bg-transparent outline-none text-gray-900 dark:text-white" /></label>
        <ul className="mt-3 max-h-72 overflow-y-auto space-y-1">
          {q.trim().length >= 2 && found.length === 0 && <li className="text-sm text-gray-500 p-2">No members found.</li>}
          {q.trim().length >= 2 && found.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-lg p-2 hover:bg-gray-50 dark:hover:bg-zinc-800">
              <Face p={p} size="w-9 h-9 text-xs" />
              <span className="flex-1 min-w-0 text-sm"><b className="block truncate text-gray-900 dark:text-white">{p.name}</b><span className="block truncate text-xs text-gray-500">{p.username ? `@${p.username}` : ""}{p.sub ? ` · ${p.sub}` : ""}</span></span>
              <button type="button" onClick={() => invite(p.id)} disabled={!!busy} className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5 disabled:opacity-60">{busy === p.id ? "…" : "Invite"}</button>
            </li>
          ))}
        </ul>
        {err && <p role="alert" className="mt-2 text-sm text-red-600">{err}</p>}
      </div>
    </div>
  );
}
