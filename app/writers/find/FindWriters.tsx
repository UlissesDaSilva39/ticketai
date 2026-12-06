"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle, Pause, Play, Search, Users } from "lucide-react";
import { WRITER_ROLES, roleName } from "@/lib/writers/core";
import { Face } from "@/components/writers/Avatars";
import WriterProfileCard from "@/components/writers/WriterProfileCard";

type Writer = { id: string; name: string; username: string | null; avatar: string | null; city: string | null; roles: string[]; genres: string[]; bio: string | null; hireRate: string | null; track: { title: string; audio: string } | null };
type MySong = { id: string; title: string; writerIds: string[] };
const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const input = "rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-gray-900 dark:text-white";

export default function FindWriters() {
  const router = useRouter();
  const audio = useRef<HTMLAudioElement | null>(null);
  const [role, setRole] = useState("");
  const [genre, setGenre] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState({ role: "", genre: "", q: "" });
  const [list, setList] = useState<Writer[] | null>(null);
  const [songs, setSongs] = useState<MySong[]>([]);
  const [playing, setPlaying] = useState<string | null>(null);
  const [inviting, setInviting] = useState<Writer | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const sp = new URLSearchParams(); if (query.role) sp.set("role", query.role); if (query.genre) sp.set("genre", query.genre); if (query.q) sp.set("q", query.q);
    const r = await fetch(`/api/writers/find?${sp}`, { cache: "no-store" }).catch(() => null);
    setList(r?.ok ? (await r.json()).writers ?? [] : []);
  }, [query]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    let live = true;
    fetch("/api/writers", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => live && setSongs((d?.songs ?? []).map((s: { id: string; title: string; writers: { id: string }[] }) => ({ id: s.id, title: s.title, writerIds: (s.writers ?? []).map((w) => w.id) })))).catch(() => undefined);
    return () => { live = false; };
  }, []);

  function listen(w: Writer) {
    const a = audio.current; if (!a || !w.track) return;
    if (playing === w.id) { a.pause(); setPlaying(null); return; }
    a.src = w.track.audio; setPlaying(w.id); a.play().catch(() => setPlaying(null));
  }
  async function invite(songId: string, w: Writer) {
    setBusy(songId); setMsg(null);
    const role = w.roles[0] ?? "composer";
    const r = await fetch(`/api/writers/${songId}/invite`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: w.id, role }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (r?.ok) { setInviting(null); setMsg({ ok: true, text: `Invite sent to ${w.name} as ${roleName(role).toLowerCase()}.` }); } else setMsg({ ok: false, text: j.error || "Couldn't send the invite." });
  }
  async function message(w: Writer) {
    setBusy(`m:${w.id}`);
    const r = await fetch("/api/messages/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ otherUserId: w.id }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (r?.ok && j.conversationId) router.push(`/messages/${j.conversationId}?draft=${encodeURIComponent(`Hi ${w.name}, I found you in the GRID Writers Room. Fancy co-writing something?`)}`);
    else setMsg({ ok: false, text: j.error || "Couldn't start the chat." });
  }

  return (
    <>
      <audio ref={audio} preload="none" onEnded={() => setPlaying(null)} onPause={() => setPlaying((p) => (audio.current?.ended ? null : p))} />
      <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="find-hero">
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Writers Room</p>
        <h1 className="text-2xl font-bold mt-1 flex items-center gap-2"><Users className="w-6 h-6" aria-hidden="true" />Find co-writers</h1>
        <p className="text-emerald-50/90 mt-2 text-sm">Composers, lyricists, topliners, arrangers and producers who are open to writing together.</p>
      </section>
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 xl:col-span-8 space-y-4 min-w-0">
          <section className={`${card} p-4`}>
            <div className="flex flex-wrap gap-1 text-xs font-bold" role="group" aria-label="Role">
              {[{ id: "", label: "All" }, ...WRITER_ROLES.filter((r) => r.id !== "other")].map((r) => <button key={r.id || "all"} type="button" aria-pressed={role === r.id} onClick={() => { setRole(r.id); setQuery({ ...query, role: r.id }); }} className={`rounded-full px-3 py-1 ${role === r.id ? "bg-emerald-700 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{r.id ? `${r.label}s` : r.label}</button>)}
            </div>
            <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setQuery({ role, genre: genre.trim(), q: q.trim() }); }}>
              <label className="flex-1 min-w-[10rem] flex items-center gap-2 rounded-full bg-gray-100 dark:bg-zinc-800 px-3 py-2 text-sm"><Search className="w-4 h-4 text-gray-500" aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or keyword" aria-label="Name or keyword" className="w-full bg-transparent outline-none text-gray-900 dark:text-white" /></label>
              <input value={genre} onChange={(e) => setGenre(e.target.value)} placeholder="Genre" aria-label="Genre" className={`${input} w-32 rounded-full`} />
              <button type="submit" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4">Search</button>
            </form>
          </section>
          {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
          <section data-testid="writer-results">
            {list === null ? <div className={`${card} h-40 animate-pulse`} /> : list.length === 0 ? <p className={`${card} p-6 text-center text-sm text-gray-500`}>No writers match yet. Set up your writer profile so others can find you too.</p> : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((w) => (
                  <li key={w.id} className={`${card} p-4 text-center flex flex-col`} data-testid="writer-card">
                    <Link href={w.username ? `/u/${w.username}` : "#"} className="mx-auto"><Face p={w} size="w-14 h-14 text-sm" /></Link>
                    <b className="mt-2 text-sm text-gray-900 dark:text-white">{w.name}</b>
                    <span className="text-[11px] text-gray-500">{w.roles.map(roleName).join(" · ")}{w.city ? ` · ${w.city}` : ""}</span>
                    {w.genres.length > 0 && <span className="text-[11px] text-gray-500">{w.genres.join(", ")}</span>}
                    {w.hireRate && <span className="mt-1 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">{w.hireRate}</span>}
                    {w.bio && <p className="mt-1 text-xs text-gray-600 dark:text-gray-400 line-clamp-2">{w.bio}</p>}
                    {w.track && <button type="button" onClick={() => listen(w)} className="mt-2 flex items-center justify-center gap-1 rounded-full bg-gray-50 dark:bg-zinc-800 p-1.5 text-[11px] font-semibold" aria-label={playing === w.id ? `Pause ${w.track.title}` : `Listen to ${w.track.title}`}>{playing === w.id ? <Pause className="w-3 h-3 text-emerald-600" aria-hidden="true" /> : <Play className="w-3 h-3 fill-emerald-600 text-emerald-600" aria-hidden="true" />}<span className="truncate">{w.track.title}</span></button>}
                    <div className="mt-auto pt-3 space-y-1.5">
                      <button type="button" onClick={() => { setMsg(null); setInviting(w); }} className="w-full rounded-full border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold py-1">Invite to a song</button>
                      <button type="button" disabled={!!busy} onClick={() => message(w)} className="w-full rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold py-1 inline-flex items-center justify-center gap-1"><MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />Message</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="col-span-12 xl:col-span-4 space-y-4"><WriterProfileCard onSaved={load} /></div>
      </div>
      {inviting && (
        <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="invite-song-title">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 p-5" data-testid="invite-to-song">
            <h2 id="invite-song-title" className="font-bold text-gray-900 dark:text-white">Invite {inviting.name} to…</h2>
            {songs.filter((x) => !x.writerIds.includes(inviting.id)).length === 0 ? <p className="mt-2 text-sm text-gray-500">{songs.length ? `${inviting.name} is already on all your songs.` : "You don't have a song yet."} <Link href="/writers" className="text-emerald-700 font-bold">Start one</Link></p> : (
              <ul className="mt-3 space-y-1">{songs.filter((x) => !x.writerIds.includes(inviting.id)).map((s) => <li key={s.id}><button type="button" disabled={!!busy} onClick={() => invite(s.id, inviting)} className="w-full text-left rounded-lg border border-gray-100 dark:border-zinc-800 p-2 text-sm hover:border-emerald-500">{busy === s.id ? "Inviting…" : s.title}</button></li>)}</ul>
            )}
            {msg && !msg.ok && <p role="alert" className="mt-2 text-sm text-red-600">{msg.text}</p>}
            <button type="button" onClick={() => setInviting(null)} className="mt-3 w-full rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold py-1.5">Cancel</button>
          </div>
        </div>
      )}
    </>
  );
}
