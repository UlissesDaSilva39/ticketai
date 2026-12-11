"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bell, Clock, Download, FileSignature, Lock, MessageCircle, Music, PenLine, Plus, Receipt, Sparkles, Star, Tag, Users, type LucideIcon } from "lucide-react";
import { useMe } from "@/lib/hooks/useMe";
import { needsYou, statusOf, type SplitSong } from "@/lib/writers/splits-hub";
import NewSplitSheet from "@/components/writers/NewSplitSheet";

type Data = { songs: SplitSong[]; summary: { songs: number; signed: number; waiting: number; needs: number; earnedPence: number; unlisted: { id: string; title: string }[] }; tier: string; limit: number | null; owned: number; canPitch: boolean };
const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const TONE = { sky: "bg-sky-100 text-sky-800", amber: "bg-amber-100 text-amber-800", emerald: "bg-emerald-100 text-emerald-800", gray: "bg-gray-100 text-gray-700" };
const COLORS = ["bg-pink-500", "bg-indigo-500", "bg-amber-500", "bg-emerald-500", "bg-sky-500"];
const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;
const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(/0$/, "")}%`;
const ICON: Record<string, LucideIcon> = { invite: Users, sign: FileSignature, remind: Clock, start: PenLine };
const green = "text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg";
const ghost = "text-xs font-bold border border-gray-300 dark:border-zinc-700 hover:bg-gray-50 dark:hover:bg-zinc-800 disabled:opacity-50 px-3 py-1.5 rounded-lg";

function Splits() {
  const sp = useSearchParams();
  const { me } = useMe();
  const [d, setD] = useState<Data | null>(null);
  const [out, setOut] = useState(false);
  const [open, setOpen] = useState(sp.get("new") === "1");
  const [note, setNote] = useState<Record<string, string>>({});
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const [flash, setFlash] = useState("");
  const load = useCallback(async () => {
    const r = await fetch("/api/splits", { credentials: "include" }).catch(() => null);
    if (r?.status === 401) return setOut(true);
    setD(r?.ok ? await r.json() : { songs: [], summary: { songs: 0, signed: 0, waiting: 0, needs: 0, earnedPence: 0, unlisted: [] }, tier: "free", limit: null, owned: 0, canPitch: false });
  }, []);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);

  async function post(songId: string, path: string, body: unknown, ok: string) {
    setNote((n) => ({ ...n, [songId]: "…" }));
    const r = await fetch(`/api/writers/${songId}/${path}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setNote((n) => ({ ...n, [songId]: r?.ok ? ok : j.error || "Couldn't do that. Try again." }));
    setBad((b) => ({ ...b, [songId]: !r?.ok }));
    if (r?.ok && path === "respond") load();
  }

  if (out) return <div className={`${card} p-8 text-center col-span-12`}><p className="font-bold">Log in to see your splits.</p><Link href="/login?redirect=/splits" className="mt-3 inline-block text-sm font-bold bg-emerald-600 text-white px-4 py-2 rounded-full">Log in</Link></div>;
  const s = d?.summary;
  const needs = d ? needsYou(d.songs) : [];
  const songs = (d?.songs ?? []).filter((x) => !x.invite);
  const remindBtn = (id: string) => <button onClick={() => post(id, "splits/remind", {}, "Reminder sent as a notification and a message")} disabled={note[id] === "…"} className={green}>Remind</button>;

  return (
    <>
      <aside className="col-span-12 lg:col-span-3 space-y-3">
        <div className={`${card} p-4`}>
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Your splits</p>
          <p className="text-3xl font-bold mt-1 tabular-nums">{s ? gbp(s.earnedPence) : "…"}</p>
          <p className="text-xs text-gray-500">your share of sales and licences on GRID</p>
          <div className="grid grid-cols-3 gap-2 mt-3 text-center">{[[s?.songs, "songs"], [s?.signed, "signed"], [s?.waiting, "waiting"]].map(([a, b]) => <div key={b as string} className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-2"><p className="font-bold tabular-nums">{a ?? "…"}</p><p className="text-[11px] text-gray-500">{b}</p></div>)}</div>
        </div>
        <nav aria-label="Related" className={`${card} p-2`}>{([[Music, "Writers Room", "/writers"], [Receipt, "Royalties", "/royalties"], [Tag, "Licensing", "/licensing"], [MessageCircle, "Messages", "/messages"]] as [LucideIcon, string, string][]).map(([I, t, h]) => (
          <Link key={h} href={h} className="flex items-center gap-2 px-2 py-2 rounded-lg text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800"><I className="w-4 h-4 text-emerald-600" aria-hidden="true" />{t}</Link>
        ))}</nav>
      </aside>

      <main className="col-span-12 lg:col-span-6 space-y-4">
        <section className={`${card} p-5`} aria-labelledby="sp-h">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h1 id="sp-h" className="text-2xl font-bold text-gray-900 dark:text-white">Splits</h1><p className="text-sm text-gray-500">Agree who owns what before release. Everyone signs, every version is kept.</p></div>
            <button onClick={() => setOpen(!open)} aria-expanded={open} className="shrink-0 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-full inline-flex items-center gap-1"><Plus className="w-4 h-4" aria-hidden="true" />New split sheet</button>
          </div>
          {flash && <p role="status" className="mt-3 text-sm rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300 p-3">{flash}</p>}
          {open && me?.user?.id && <NewSplitSheet meId={me.user.id} onDone={(m) => { setFlash(m); setOpen(false); load(); }} />}
        </section>

        {needs.length > 0 && (
          <section className={card} aria-labelledby="ny-h">
            <div className="p-4 border-b border-gray-100 dark:border-zinc-800 flex items-center gap-2"><Bell className="w-4 h-4 text-amber-600" aria-hidden="true" /><h2 id="ny-h" className="font-bold">Needs you</h2><span className="text-[10px] bg-red-500 text-white rounded-full px-1.5 font-bold">{needs.length}</span></div>
            <ul>{needs.map((n) => { const I = ICON[n.kind]; return (
              <li key={`${n.kind}-${n.songId}`} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 border-b border-gray-100 dark:border-zinc-800 last:border-0">
                <I className="w-5 h-5 text-emerald-600 shrink-0 hidden sm:block" aria-hidden="true" />
                <div className="flex-1 min-w-0"><p className="text-sm text-gray-900 dark:text-white">{n.text}</p>{note[n.songId] && note[n.songId] !== "…" && <p role="status" className={`text-xs mt-0.5 ${bad[n.songId] ? "text-amber-700" : "text-emerald-700"}`}>{note[n.songId]}</p>}</div>
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  {n.kind === "invite" && <><Link href={`/writers/${n.songId}`} className={green}>Review &amp; accept</Link><button onClick={() => post(n.songId, "respond", { action: "decline" }, "Declined")} className={ghost}>Decline</button></>}
                  {n.kind === "sign" && <Link href={`/writers/${n.songId}`} className={green}>Review &amp; sign</Link>}
                  {n.kind === "remind" && remindBtn(n.songId)}
                  {n.kind === "start" && <Link href={`/writers/${n.songId}`} className={green}>Make the split sheet</Link>}
                </div>
              </li>); })}</ul>
          </section>
        )}

        <section className={card} aria-labelledby="all-h">
          <div className="p-4 border-b border-gray-100 dark:border-zinc-800"><h2 id="all-h" className="font-bold">All your split sheets</h2></div>
          {!d ? <p className="p-4 text-sm text-gray-500">Loading…</p> : songs.length === 0 ? (
            <div className="p-6 text-sm text-gray-600 dark:text-gray-400">No songs yet. A split sheet records who wrote what and who owns which share, signed by everyone, so there are no arguments when the money comes in. <button onClick={() => setOpen(true)} className="font-semibold text-emerald-700 hover:underline">Make your first one</button></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[620px]">
                <thead><tr className="text-xs text-gray-500 text-left"><th className="p-3 font-semibold">Song</th><th className="font-semibold">Writers</th><th className="font-semibold">Your share</th><th className="font-semibold">Status</th><th className="font-semibold">You earned</th><th /></tr></thead>
                <tbody>{songs.map((x) => { const st = statusOf(x); return (
                  <tr key={x.id} className="border-t border-gray-100 dark:border-zinc-800">
                    <td className="p-3 font-semibold"><Link href={`/writers/${x.id}`} className="hover:underline">{x.title}</Link>{note[x.id] && note[x.id] !== "…" && <span role="status" className={`block text-xs font-normal ${bad[x.id] ? "text-amber-700" : "text-emerald-700"}`}>{note[x.id]}</span>}</td>
                    <td><span className="flex -space-x-2">{x.writers.slice(0, 5).map((p, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      p.avatar ? <img key={p.id} src={p.avatar} alt={p.name} title={p.name} className="w-7 h-7 rounded-full object-cover ring-2 ring-white dark:ring-zinc-900" /> :
                      <span key={p.id} title={p.name} aria-label={p.name} className={`w-7 h-7 rounded-full ${COLORS[i % COLORS.length]} text-white text-[11px] font-bold grid place-items-center ring-2 ring-white dark:ring-zinc-900`}>{p.name[0]?.toUpperCase()}</span>))}</span></td>
                    <td className="font-bold tabular-nums">{x.myPct !== null ? pct(x.myPct) : "—"}</td>
                    <td><span className={`text-xs font-bold px-2 py-1 rounded whitespace-nowrap ${TONE[st.tone]}`}>{st.label}</span></td>
                    <td className="tabular-nums">{x.listed ? gbp(x.earnedPence) : "—"}</td>
                    <td className="pr-3"><span className="flex gap-1.5 justify-end">
                      {st.key === "signed" && <a href={`/api/writers/${x.id}/splits/pdf`} className={`${ghost} inline-flex items-center gap-1`}><Download className="w-3 h-3" aria-hidden="true" />PDF</a>}
                      {(st.key === "signed" || (st.key === "solo" && x.sheet?.status === "signed")) && !x.listed && <Link href={`/writers/${x.id}`} className={green}>License it</Link>}
                      {st.key === "waiting" && remindBtn(x.id)}
                      {st.key === "sign" && <Link href={`/writers/${x.id}`} className={green}>Review &amp; sign</Link>}
                      {(st.key === "draft" || (st.key === "solo" && !x.sheet)) && <Link href={`/writers/${x.id}`} className={ghost}>{st.key === "solo" ? "Add a co-writer" : "Open"}</Link>}
                    </span></td>
                  </tr>); })}</tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <aside className="col-span-12 lg:col-span-3 space-y-3">
        {s && s.unlisted.length > 0 && (
          <div className={`${card} p-4 border-emerald-300 dark:border-emerald-800`}>
            <Sparkles className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            <p className="font-bold text-sm mt-1">Earn from your signed songs</p>
            <p className="text-xs text-gray-500">{s.unlisted.length === 1 ? `“${s.unlisted[0].title}” is signed but not for sale.` : `${s.unlisted.length} signed songs aren't for sale yet.`} License them for films, ads and creators; every writer gets their share automatically.</p>
            <Link href={`/writers/${s.unlisted[0].id}`} className="mt-2 inline-block text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-full">License it</Link>
          </div>
        )}
        <Link href="/writers/briefs" className={`${card} p-4 block hover:border-emerald-500`}>
          <PenLine className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          <span className="block font-bold text-sm mt-1">Pitch to briefs</span>
          <span className="block text-xs text-gray-500">Labels and supervisors post what they need. Pitch a signed song.</span>
          {d && !d.canPitch && <span className="text-xs font-bold text-amber-600 mt-2 inline-flex items-center gap-1"><Star className="w-3.5 h-3.5" aria-hidden="true" />With Pro</span>}
        </Link>
        {d && d.limit !== null && (
          <div className={`${card} p-4 ${d.owned >= d.limit ? "border-amber-300 dark:border-amber-800" : ""}`}>
            <Lock className="w-4 h-4 text-amber-600" aria-hidden="true" />
            <p className="font-bold text-sm mt-1">{Math.min(d.owned, d.limit)} of {d.limit} song rooms used</p>
            <p className="text-xs text-gray-500">Your plan runs {d.limit} songs at once. Pro is unlimited.</p>
            <Link href="/settings/subscriptions" className="mt-2 inline-block text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-full">Get Pro</Link>
          </div>
        )}
        <Link href="/royalties" className={`${card} p-4 block hover:border-emerald-500`}>
          <Receipt className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          <span className="block font-bold text-sm mt-1">Streaming royalties</span>
          <span className="block text-xs text-gray-500">Import a statement to see what each song earned on Spotify and other services.</span>
          <span className="block text-xs font-bold text-emerald-700 mt-2">Import a statement →</span>
        </Link>
      </aside>
    </>
  );
}

export default function SplitsPage() {
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1280px] px-4 py-6 grid grid-cols-12 gap-6">
        <Suspense fallback={<p className="col-span-12 text-sm text-gray-500">Loading…</p>}><Splits /></Suspense>
      </div>
    </div>
  );
}
