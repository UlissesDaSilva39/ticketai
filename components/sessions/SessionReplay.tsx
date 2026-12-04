"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, ExternalLink, Film, Play, Ticket } from "lucide-react";
import ConsentEmbed from "@/components/consent/ConsentEmbed";
import { parseStreamLink, playerSrc } from "@/lib/live/catalog";
import { gbp } from "@/lib/live/session-money";

const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800";

/** After a session: the replay for people with access, "Get the replay" for everyone else. */
export function ReplayViewer({ streamId, title, replay, ticketPence, onSale, signedIn }: { streamId: string; title: string; replay: { url: string | null; until: string | null }; ticketPence: number | null; onSale: boolean; signedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const yt = replay.url ? parseStreamLink(replay.url) : null;
  const until = replay.until ? new Date(replay.until).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null;

  async function buy() {
    if (!signedIn) return router.push(`/login?redirect=${encodeURIComponent(`/live/${streamId}`)}`);
    setBusy(true);
    setError("");
    const r = await fetch(`/api/live/${streamId}/buy`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "ticket" }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && d.url) return window.location.assign(d.url);
    setBusy(false);
    setError(d.error || "Couldn't start checkout. You haven't been charged.");
  }

  return (
    <section aria-label="Replay" className={`${card} p-4 mx-3 sm:mx-0`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Film className="w-5 h-5" /></span>
        <div className="flex-1 min-w-[180px]">
          <p className="font-bold text-gray-900 dark:text-white">Replay</p>
          {until && <p className="text-xs text-gray-500 inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" aria-hidden="true" />Available until {until}</p>}
        </div>
        {replay.url ? (
          yt?.provider === "youtube" ? (
            <button type="button" onClick={() => setOpen((x) => !x)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700"><Play className="w-4 h-4" aria-hidden="true" />{open ? "Hide replay" : "Watch replay"}</button>
          ) : (
            <a href={replay.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700"><ExternalLink className="w-4 h-4" aria-hidden="true" />Watch replay</a>
          )
        ) : ticketPence && onSale ? (
          <button type="button" onClick={buy} disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"><Ticket className="w-4 h-4" aria-hidden="true" />{busy ? "Opening checkout…" : `Get the replay · ${gbp(ticketPence)}`}</button>
        ) : null}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
      {open && yt && (
        <div className="relative aspect-video mt-3 rounded-xl overflow-hidden bg-black">
          <ConsentEmbed src={playerSrc(yt, "")} title={`${title} (replay)`} className="absolute inset-0 w-full h-full" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
        </div>
      )}
    </section>
  );
}

/** Host only: paste the recording link after the session. */
export function ReplayForm({ streamId, initial, paid }: { streamId: string; initial: string | null; paid: boolean }) {
  const router = useRouter();
  const [url, setUrl] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await fetch(`/api/live/${streamId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ replayUrl: url }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: d.error || "Couldn't save. Try again." });
    setMsg({ ok: true, text: url.trim() ? "Replay saved." : "Replay removed." });
    router.refresh();
  }
  return (
    <form onSubmit={save} className="space-y-2">
      <label htmlFor="replay-url" className="block text-sm font-semibold text-gray-700 dark:text-gray-300">Replay link</label>
      <div className="flex gap-2">
        <input id="replay-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" className="flex-1 min-w-0 px-3 py-2 rounded-full border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm" />
        <button type="submit" disabled={busy} className="px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60">Save</button>
      </div>
      <p className="text-xs text-gray-500">{paid ? "Only people with a ticket see it. Keep the YouTube video Unlisted." : "Everyone who opens this session can watch it."}</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
    </form>
  );
}
