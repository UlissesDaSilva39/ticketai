"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Copy, Download, ExternalLink, Eye, EyeOff, Trash2 } from "lucide-react";
import type { LinkItem, LinkPage } from "@/lib/link/core";

const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const field = "w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const primary = "px-4 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50";
const iconBtn = "w-8 h-8 rounded-lg grid place-items-center border border-gray-200 dark:border-zinc-700 text-gray-600 dark:text-gray-300 hover:border-emerald-500 disabled:opacity-30";

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 w-4 h-4 accent-emerald-600" />
      <span className="text-sm"><span className="font-semibold text-gray-900 dark:text-white">{label}</span>{hint && <span className="block text-xs text-gray-500">{hint}</span>}</span>
    </label>
  );
}

export default function LinkEditor({ username, origin, initialPage, initialItems, canAi, canExport, fans }: { username: string | null; origin: string; initialPage: LinkPage; initialItems: LinkItem[]; canAi: boolean; canExport: boolean; fans: number }) {
  const router = useRouter();
  const [page, setPage] = useState(initialPage);
  const [items, setItems] = useState(initialItems);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ where: "page" | "links"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const pageUrl = username ? `${origin}/@${username}` : null;
  const set = <K extends keyof LinkPage>(k: K, v: LinkPage[K]) => setPage((p) => ({ ...p, [k]: v }));

  const run = async (fn: () => Promise<void>, ok?: string, where: "page" | "links" = "links") => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
      if (ok) setNote({ where, text: ok });
      router.refresh();
    } catch (e) {
      setNote({ where, text: e instanceof Error ? e.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  };

  const save = () => run(() => call("/api/link/me", "PUT", page), "Saved. Your page is up to date.", "page");
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const d = await call("/api/link/items", "POST", { title, url });
      setItems((xs) => [...xs, d.item]);
      setTitle("");
      setUrl("");
    }, "Link added.");
  };
  const move = (i: number, dir: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setItems(next);
    void run(() => call("/api/link/items", "PUT", { order: next.map((x) => x.id) }));
  };
  const toggle = (it: LinkItem) => run(async () => {
    await call(`/api/link/items/${it.id}`, "PATCH", { active: !it.active });
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, active: !x.active } : x)));
  });
  const remove = (it: LinkItem) => {
    if (!window.confirm(`Remove “${it.title}”?`)) return;
    void run(async () => {
      await call(`/api/link/items/${it.id}`, "DELETE");
      setItems((xs) => xs.filter((x) => x.id !== it.id));
    }, "Link removed.");
  };
  const copy = async () => {
    if (!pageUrl) return;
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy your link:", pageUrl);
    }
  };

  return (
    <div className="space-y-5">
      <section className={`${card} p-5`}>
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Your link</p>
        {pageUrl ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="flex-1 min-w-0 truncate rounded-xl bg-gray-50 dark:bg-zinc-800 px-3 py-2 text-sm text-gray-900 dark:text-white">{pageUrl}</code>
            <button type="button" onClick={copy} className={primary}><Copy className="inline w-4 h-4 mr-1" aria-hidden="true" />{copied ? "Copied ✓" : "Copy"}</button>
            <a href={`/@${username}`} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl text-sm font-bold border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400"><ExternalLink className="inline w-4 h-4 mr-1" aria-hidden="true" />View</a>
          </div>
        ) : (
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Choose a username in <Link href="/settings" className="underline text-emerald-700">Settings</Link> to get your link.</p>
        )}
        <p className="mt-2 text-xs text-gray-500">Paste it in your Instagram, TikTok and YouTube bio.</p>
      </section>

      <section className={`${card} p-5 space-y-4`}>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">Your page</h2>
        <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Headline<input value={page.headline ?? ""} onChange={(e) => set("headline", e.target.value)} maxLength={120} placeholder="e.g. Afrobeats DJ · London · Booking for 2027" className={`mt-1 ${field}`} /></label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Featured release title<input value={page.featured_title ?? ""} onChange={(e) => set("featured_title", e.target.value)} maxLength={80} placeholder="e.g. “Lagos Nights”, out now" className={`mt-1 ${field}`} /></label>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Featured link<input value={page.featured_url ?? ""} onChange={(e) => set("featured_url", e.target.value)} maxLength={500} placeholder="https://open.spotify.com/…" className={`mt-1 ${field}`} /></label>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Toggle label="Show my upcoming GRID events" hint="With ticket links" checked={page.show_events} onChange={(v) => set("show_events", v)} />
          <Toggle label="Show my Marketplace items" hint="Beats, sample packs, services, merch" checked={page.show_products} onChange={(v) => set("show_products", v)} />
          <Toggle label="Collect fans' emails" hint={`“Get new music first”: ${fans} so far`} checked={page.collect_emails} onChange={(v) => set("collect_emails", v)} />
          <Toggle label="Page is live" hint="Turn off to hide your GRID Link" checked={page.enabled} onChange={(v) => set("enabled", v)} />
        </div>
        <div className={`rounded-xl border p-4 ${canAi ? "border-emerald-200 dark:border-emerald-900" : "border-gray-200 dark:border-zinc-800"}`}>
          <Toggle label="“Ask my AI” on my page (Pro)" hint="Answers fans' and bookers' questions from your page and the notes below, then points them to book, buy or listen." checked={canAi && page.ai_enabled} disabled={!canAi} onChange={(v) => set("ai_enabled", v)} />
          <label className="block mt-3 text-sm font-semibold text-gray-800 dark:text-gray-200">
            What should your AI know? <span className="font-normal text-gray-500">(fees, travel, set lengths, FAQs)</span>
            <textarea value={page.ai_notes ?? ""} onChange={(e) => set("ai_notes", e.target.value)} disabled={!canAi} rows={4} maxLength={2000} placeholder="e.g. Club sets from £250, weddings from £600. Based in London, travel UK-wide. 2–4 hour sets. Own CDJs available." className={`mt-1 ${field} disabled:opacity-50`} />
          </label>
          {!canAi && <p className="mt-2 text-xs text-gray-500">Available on <Link href="/pro" className="font-bold text-emerald-700 underline">GRID Pro</Link>.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={busy} className={primary}>Save page</button>
          {note?.where === "page" && <p className="text-sm text-gray-600 dark:text-gray-400" role="status">{note.text}</p>}
        </div>
      </section>

      <section className={`${card} p-5 space-y-4`}>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">Links</h2>
        {items.length === 0 ? (
          <p className="text-sm text-gray-500">No links yet. Add your Spotify, YouTube, website, merch store or anything else.</p>
        ) : (
          <ul className="space-y-2">
            {items.map((it, i) => (
              <li key={it.id} className={`flex items-center gap-2 rounded-xl border border-gray-200 dark:border-zinc-800 p-2.5 ${it.active ? "" : "opacity-60"}`}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-gray-900 dark:text-white truncate">{it.title}</span>
                  <span className="block text-xs text-gray-500 truncate">{it.url}</span>
                </span>
                <button type="button" aria-label={`Move ${it.title} up`} onClick={() => move(i, -1)} disabled={busy || i === 0} className={iconBtn}><ArrowUp className="w-4 h-4" /></button>
                <button type="button" aria-label={`Move ${it.title} down`} onClick={() => move(i, 1)} disabled={busy || i === items.length - 1} className={iconBtn}><ArrowDown className="w-4 h-4" /></button>
                <button type="button" aria-label={it.active ? `Hide ${it.title}` : `Show ${it.title}`} onClick={() => toggle(it)} disabled={busy} className={iconBtn}>{it.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</button>
                <button type="button" aria-label={`Remove ${it.title}`} onClick={() => remove(it)} disabled={busy} className={iconBtn}><Trash2 className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={add} className="grid sm:grid-cols-[1fr_1.4fr_auto] gap-2">
          <label><span className="sr-only">Link title</span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Title, e.g. Watch my new video" className={field} /></label>
          <label><span className="sr-only">Link address</span><input value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} placeholder="https://…" className={field} /></label>
          <button type="submit" disabled={busy || !title.trim() || !url.trim()} className={primary}>Add link</button>
        </form>
        {note?.where === "links" && <p className="text-sm text-gray-600 dark:text-gray-400" role="status">{note.text}</p>}
      </section>

      <section className={`${card} p-5 flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Your fans</h2>
          <p className="text-sm text-gray-500">{fans} {fans === 1 ? "person has" : "people have"} joined your list from your GRID Link.</p>
        </div>
        {canExport ? (
          // A file download, not a page: a plain link is right here.
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a href="/api/link/fans" className={primary}><Download className="inline w-4 h-4 mr-1" aria-hidden="true" />Download CSV</a>
        ) : (
          <Link href="/pro" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Download your list with Premium →</Link>
        )}
      </section>
    </div>
  );
}
