"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { WRITER_ROLES } from "@/lib/writers/core";
import { checkNewSheet } from "@/lib/writers/splits-hub";

type Person = { id: string; name: string; username: string | null; avatar: string | null };
type Row = { person: Person; role: string; pct: string };
const field = "w-full bg-white dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500";
const lab = "block text-xs font-bold text-gray-500 uppercase mb-1";

/** Quick new split sheet: starts a Writers Room song and sends the split to every co-writer to accept and sign. */
export default function NewSplitSheet({ meId, onDone }: { meId: string; onDone: (msg: string) => void }) {
  const [title, setTitle] = useState("");
  const [myRole, setMyRole] = useState("composer");
  const [myPct, setMyPct] = useState("100");
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; upgrade?: boolean } | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return;
    let alive = true;
    const t = setTimeout(() => {
      fetch(`/api/writers/people?q=${encodeURIComponent(q.trim())}`, { credentials: "include" }).then((r) => (r.ok ? r.json() : { people: [] })).catch(() => ({ people: [] }))
        .then((d) => alive && setFound(((d.people as Person[]) ?? []).filter((p) => p.id !== meId && !rows.some((r) => r.person.id === p.id))));
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q, meId, rows]);

  function add(p: Person) {
    const next = [...rows, { person: p, role: "lyricist", pct: "" }];
    const even = Math.floor((100 / (next.length + 1)) * 100) / 100;
    setRows(next.map((r) => ({ ...r, pct: String(even) })));
    setMyPct(String(Math.round((100 - even * next.length) * 100) / 100));
    setQ(""); setFound([]);
  }
  const sheet = [{ userId: meId, pct: Number(myPct) }, ...rows.map((r) => ({ userId: r.person.id, pct: Number(r.pct) }))];
  const problem = checkNewSheet(title, sheet);
  const total = Math.round(sheet.reduce((t, r) => t + (Number(r.pct) || 0) * 100, 0)) / 100;

  async function create() {
    setBusy(true); setErr(null);
    const r = await fetch("/api/writers", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim(), role: myRole }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok || !d.id) { setBusy(false); return setErr({ text: d.error || "Couldn't start the song. Try again.", upgrade: r?.status === 402 }); }
    const shares = [{ userId: meId, role: myRole, pct: Number(myPct) }, ...rows.map((x) => ({ userId: x.person.id, role: x.role, pct: Number(x.pct) }))];
    const r2 = await fetch(`/api/writers/${d.id}/import`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: shares, confirm: true }) }).catch(() => null);
    const d2 = r2 ? await r2.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r2?.ok) return setErr({ text: `The song was created, but the split couldn't be sent: ${d2.error || "try again from the song room."}` });
    onDone(rows.length ? `“${title.trim()}” is set up. ${rows.length === 1 ? rows[0].person.name : `${rows.length} co-writers`} got a notification to accept and sign.` : `“${title.trim()}” is set up. Sign your split sheet below.`);
    setTitle(""); setRows([]); setMyPct("100");
  }

  return (
    <div className="mt-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-900/10 p-4 space-y-3">
      <p className="text-sm font-bold">New split sheet</p>
      <div className="grid sm:grid-cols-3 gap-3">
        <label className="sm:col-span-1"><span className={lab}>Song title</span><input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Working title" className={field} /></label>
        <label><span className={lab}>Your role</span><select value={myRole} onChange={(e) => setMyRole(e.target.value)} className={field}>{WRITER_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <label><span className={lab}>Your share (%)</span><input inputMode="decimal" value={myPct} onChange={(e) => setMyPct(e.target.value)} className={field} /></label>
      </div>
      {rows.map((r, i) => (
        <div key={r.person.id} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-end">
          <p className="text-sm font-semibold truncate pb-2">{r.person.name}{r.person.username ? <span className="text-gray-500 font-normal"> @{r.person.username}</span> : null}</p>
          <select aria-label={`Role for ${r.person.name}`} value={r.role} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))} className={`${field} w-32`}>{WRITER_ROLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
          <input aria-label={`Share for ${r.person.name}`} inputMode="decimal" value={r.pct} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, pct: e.target.value } : x)))} className={`${field} w-20`} />
          <button onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Remove ${r.person.name}`} className="pb-2 text-gray-500 hover:text-red-600"><X className="w-4 h-4" /></button>
        </div>
      ))}
      <div className="relative">
        <input aria-label="Add a co-writer" value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) setFound([]); }} placeholder="+ Add a co-writer: name or @username" className={field} />
        {found.length > 0 && (
          <ul className="absolute z-10 left-0 right-0 mt-1 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 rounded-lg shadow-lg max-h-56 overflow-y-auto">{found.map((p) => (
            <li key={p.id}><button onClick={() => add(p)} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-zinc-800">{p.name}{p.username ? <span className="text-gray-500"> @{p.username}</span> : null}</button></li>
          ))}</ul>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={create} disabled={busy || !!problem} className="text-sm font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-full">{busy ? "Setting up…" : rows.length ? "Create and send for signatures" : "Create split sheet"}</button>
        <span className={`text-xs font-semibold ${total === 100 ? "text-emerald-700" : "text-amber-700"}`}>Total {total}%{total === 100 ? " ✓" : ""}</span>
        {problem && title && <span className="text-xs text-gray-500">{problem}</span>}
      </div>
      {err && <p role="alert" className="text-sm text-red-600">{err.text}{err.upgrade && <> <Link href="/settings/subscriptions" className="font-bold underline">See plans</Link></>}</p>}
      <p className="text-xs text-gray-500">Each co-writer gets a notification to accept and sign. Nobody&apos;s share changes without everyone signing again.</p>
    </div>
  );
}
