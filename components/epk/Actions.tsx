"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, MessageCircle, Plus, Rocket, Share2, Trash2 } from "lucide-react";
import { MAX_HIGHLIGHTS, MAX_PHOTOS, type Highlight } from "@/lib/epk/core";

const btn2 = "rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 font-bold px-4 py-2 text-sm inline-flex items-center gap-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-60";

export function MessageButton({ userId, name, username, signedIn }: { userId: string; name: string; username: string; signedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    if (!signedIn) return router.push(`/login?redirect=/epk/${username}`);
    setBusy(true); setErr("");
    const r = await fetch("/api/messages/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ otherUserId: userId }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && j.conversationId) router.push(`/messages/${j.conversationId}?draft=${encodeURIComponent(`Hi ${name}, I saw your EPK on GRID and I'd like to talk about a booking.`)}`);
    else setErr(j.error || "Couldn't start the chat.");
  }
  return <span className="inline-flex flex-col"><button type="button" onClick={go} disabled={busy} className={btn2} data-testid="epk-message"><MessageCircle className="w-4 h-4" aria-hidden="true" />Message</button>{err && <span role="alert" className="text-xs text-red-600 mt-1">{err}</span>}</span>;
}

export function ShareButtons({ path }: { path: string }) {
  const [note, setNote] = useState("");
  const url = () => `${window.location.origin}${path}`;
  async function copy() { try { await navigator.clipboard.writeText(url()); setNote("Link copied"); } catch { setNote(url()); } }
  async function share() {
    if (navigator.share) { try { await navigator.share({ title: "My EPK on GRID", url: url() }); return; } catch { return; } }
    await copy();
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} className={btn2} data-testid="epk-copy"><Link2 className="w-4 h-4" aria-hidden="true" />Copy public link</button>
        <button type="button" onClick={share} className={btn2}><Share2 className="w-4 h-4" aria-hidden="true" />Share</button>
      </div>
      <p className="mt-2 text-xs text-gray-500" role="status">{note || "Promoters can open it without logging in."}</p>
    </div>
  );
}

export function BoostButton({ userId }: { userId: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    setBusy(true); setErr("");
    const r = await fetch("/api/promote/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "profile", refId: userId, plan: "7d", returnTo: "/epk" }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && j.url) { window.location.href = j.url; return; }
    setBusy(false); setErr(j.error || "Boost isn't available right now.");
  }
  return <div><button type="button" onClick={go} disabled={busy} className="mt-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 text-sm inline-flex items-center gap-1 disabled:opacity-60" data-testid="epk-boost"><Rocket className="w-4 h-4" aria-hidden="true" />{busy ? "Opening checkout…" : "Boost my EPK · 7 days £12.99"}</button>{err && <p role="alert" className="text-xs text-red-600 mt-1">{err}</p>}</div>;
}

const input = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm";

export function PressEditor({ initial }: { initial: { highlights: Highlight[]; photos: string[]; riderUrl: string | null } }) {
  const router = useRouter();
  const [h, setH] = useState<Highlight[]>(initial.highlights.length ? initial.highlights : [{ text: "", url: null }]);
  const [photos, setPhotos] = useState<string[]>(initial.photos);
  const [photo, setPhoto] = useState("");
  const [rider, setRider] = useState(initial.riderUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/epk/press", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ highlights: h.filter((x) => x.text.trim()).map((x) => ({ text: x.text, url: x.url?.trim() || null })), photos, riderUrl: rider.trim() || null }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: j.error || "Couldn't save." });
    setMsg({ ok: true, text: "Saved. Your public EPK is updated." });
    router.refresh();
  }
  return (
    <details id="press-edit" className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5 scroll-mt-20" data-testid="press-editor">
      <summary className="cursor-pointer font-bold text-gray-900 dark:text-white">Edit press highlights, photos and tech rider</summary>
      <p className="mt-2 text-xs text-gray-500">Only add press you can link to. Promoters trust what they can check.</p>
      <div className="mt-3 space-y-2">
        {h.map((x, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
            <input value={x.text} maxLength={200} onChange={(e) => setH(h.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)))} placeholder="e.g. Headlined Jazz Café, Oct 2026" className={input} aria-label={`Highlight ${i + 1}`} />
            <input value={x.url ?? ""} onChange={(e) => setH(h.map((y, j) => (j === i ? { ...y, url: e.target.value } : y)))} placeholder="https:// link (optional)" className={input} aria-label={`Highlight ${i + 1} link`} />
            <button type="button" onClick={() => setH(h.filter((_, j) => j !== i))} className="rounded-lg border border-gray-300 dark:border-zinc-700 px-2" aria-label={`Remove highlight ${i + 1}`}><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
          </div>
        ))}
        {h.length < MAX_HIGHLIGHTS && <button type="button" onClick={() => setH([...h, { text: "", url: null }])} className="text-sm font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1"><Plus className="w-4 h-4" aria-hidden="true" />Add a highlight</button>}
      </div>
      <p className="mt-4 text-sm font-semibold">Press photos (links)</p>
      <div className="mt-1 flex gap-2"><input value={photo} onChange={(e) => setPhoto(e.target.value)} placeholder="https://… .jpg" className={input} aria-label="Press photo link" /><button type="button" disabled={photos.length >= MAX_PHOTOS || !photo.trim()} onClick={() => { setPhotos([...photos, photo.trim()]); setPhoto(""); }} className="rounded-lg border border-gray-300 dark:border-zinc-700 px-3 text-sm font-bold disabled:opacity-50">Add</button></div>
      {photos.length > 0 && <ul className="mt-2 space-y-1 text-xs">{photos.map((u, i) => <li key={u + i} className="flex items-center gap-2"><span className="truncate flex-1">{u}</span><button type="button" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} aria-label="Remove photo" className="p-1"><Trash2 className="w-3.5 h-3.5" aria-hidden="true" /></button></li>)}</ul>}
      <label className="mt-4 block text-sm font-semibold">Tech rider (link to a PDF or doc)<input value={rider} onChange={(e) => setRider(e.target.value)} placeholder="https://" className={`${input} mt-1`} /></label>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
      <button type="button" onClick={save} disabled={busy} className="mt-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 text-sm disabled:opacity-60" data-testid="press-save">{busy ? "Saving…" : "Save press kit"}</button>
    </details>
  );
}
