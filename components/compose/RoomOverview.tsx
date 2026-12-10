"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, History, Share2, Sparkles, Link2, MessageSquare, Music2, Play, Plus, ShoppingBag, Upload, X } from "lucide-react";
import SplitHistory from "@/components/writers/SplitHistory";
import ImportSplits from "@/components/writers/ImportSplits";

type Share = { id: string; name: string; role: string; pct: number; signedAt: string | null };
type Overview = {
  me: { id: string; isOwner: boolean };
  sheet: { version: number; status: string; updatedAt: string; updatedBy: string | null; previous: number; shares: Share[]; signed: number } | null;
  waiting: { kind: string; text: string; userId?: string; pct?: number; note?: string | null; canAnswer?: boolean }[];
  parts: { id: string; part: string; title: string; by: string; version: number; at: string }[];
  demos: { id: string; title: string; by: string; at: string }[];
  comments: { id: string; by: string; body: string; bar: number | null; part: string | null; at: string }[];
  money: { totalPence: number; licencePence: number; merchPence: number; perUser: { id: string; name: string; pence: number }[] };
  merch: { listingId: string; title: string; pricePence: number; sold: number; seller: string; shared: boolean; mine: boolean; coverUrl: string | null }[];
};
export type RoomTab = "parts" | "demos" | "splits" | "agreements" | "license";

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const ago = (iso: string) => {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 7 ? `${d} days ago` : day(iso);
};
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const COLORS = ["bg-emerald-700", "bg-indigo-600", "bg-amber-600", "bg-sky-600", "bg-rose-600", "bg-violet-600"];
const pill = "rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-3 py-1.5 hover:border-emerald-500 disabled:opacity-50";

/** Everything about the song on one page: who it's waiting on, the split and signatures, parts, comments, money and merch. */
export default function RoomOverview({ songId, compose, onOpen, onChanged }: { songId: string; compose: boolean; onOpen: (t: RoomTab) => void; onChanged: () => void }) {
  const [o, setO] = useState<Overview | null>(null);
  const [v, setV] = useState(0);
  const [history, setHistory] = useState(false);
  const [importing, setImporting] = useState(false);
  const [linking, setLinking] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState("");
  const reload = () => {
    setV((x) => x + 1);
    onChanged();
  };

  const [teasers, setTeasers] = useState<{ signed: boolean; writers: string[]; allowed: string[]; waiting: string[]; mine: boolean; onSplit: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/writers/${songId}/overview`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setO(d))
      .catch(() => undefined);
    fetch(`/api/writers/${songId}/teasers`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setTeasers(d))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [songId, v]);

  async function post(url: string, body: unknown, key: string, ok: string) {
    setBusy(key);
    setMsg(null);
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    setMsg(r?.ok ? { ok: true, text: ok } : { ok: false, text: j.error || "Couldn't do that. Try again." });
    if (r?.ok) reload();
  }

  if (!o) return <div className={`${card} h-64 animate-pulse`} aria-busy="true" />;
  const colorOf = (id: string) => COLORS[Math.max(0, (o.sheet?.shares ?? []).findIndex((s) => s.id === id)) % COLORS.length];

  return (
    <div className="space-y-4" data-testid="room-overview">
      {o.waiting.length > 0 && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900 p-3 text-sm text-amber-900 dark:text-amber-200 space-y-2" data-testid="waiting">
          {o.waiting.map((w, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="flex-1 min-w-[12rem]">
                <b>Waiting on</b> {w.text}
                {w.note ? <span className="block text-xs mt-0.5">“{w.note}”</span> : null}
              </span>
              {w.kind === "sign" && (
                <button type="button" className={pill} disabled={!!busy} onClick={() => post(`/api/writers/${songId}/splits/remind`, {}, "remind", "Reminder sent.")}>
                  Remind
                </button>
              )}
              {w.kind === "counter" && w.canAnswer && (
                <>
                  <button type="button" className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5 disabled:opacity-50" disabled={!!busy} onClick={() => post(`/api/writers/${songId}/proposals`, { userId: w.userId, action: "accept_counter" }, "counter", `Agreed to ${w.pct}%. They've joined the song.`)}>
                    Accept {w.pct}%
                  </button>
                  <button type="button" className={pill} disabled={!!busy} onClick={() => post(`/api/writers/${songId}/proposals`, { userId: w.userId, action: "keep" }, "keep", "Kept your offer. They've been told.")}>
                    Keep my offer
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {teasers?.signed && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-900 p-3 text-sm text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center gap-2" data-testid="teaser-banner">
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          {teasers.waiting.length === 0 ? (
            <>
              <span className="flex-1 min-w-[12rem]"><b>Everyone signed.</b> Let people hear it: share a 20-second teaser.</span>
              <Link href={`/create?template=finished&song=${songId}`} className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5" data-testid="share-teaser">Share a teaser</Link>
            </>
          ) : (
            <>
              <span className="flex-1 min-w-[12rem]"><b>Teasers on social media:</b> {teasers.allowed.length} of {teasers.writers.length} writers allowed. Everyone on the split needs to allow it.</span>
              {teasers.onSplit && !teasers.mine && (
                <button type="button" className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5" disabled={!!busy} onClick={() => post(`/api/writers/${songId}/teasers`, { allow: true }, "teasers", "You've allowed 30-second teasers.")} data-testid="allow-teasers-room">Allow teasers from me</button>
              )}
            </>
          )}
        </div>
      )}
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>
          {msg.text}
        </p>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        <section className={`${card} p-4 lg:col-span-2`} data-testid="ov-splits">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-gray-900 dark:text-white">{o.sheet ? `Split sheet · v${o.sheet.version}` : "Split sheet"}</h2>
            {o.sheet && (
              <span className={`text-xs font-bold rounded-full px-2 py-1 ${o.sheet.status === "signed" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"}`}>
                {o.sheet.status === "signed" ? "Signed by everyone" : `${o.sheet.signed} of ${o.sheet.shares.length} signed`}
              </span>
            )}
          </div>
          {o.sheet ? (
            <>
              <p className="text-xs text-gray-500 flex flex-wrap items-center gap-1 mt-0.5">
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                Updated {day(o.sheet.updatedAt)}
                {o.sheet.updatedBy ? ` by ${o.sheet.updatedBy}` : ""} ·{" "}
                <button type="button" className="underline hover:text-emerald-700" onClick={() => setHistory(true)} data-testid="open-history">
                  {o.sheet.previous === 0 ? "History" : `${o.sheet.previous} previous version${o.sheet.previous === 1 ? "" : "s"}`}
                </button>
              </p>
              <ul className="mt-3 divide-y divide-gray-100 dark:divide-zinc-800">
                {o.sheet.shares.map((s) => (
                  <li key={s.id} className="py-2 flex items-center gap-3 text-sm">
                    <span className={`w-8 h-8 rounded-full grid place-items-center text-xs font-bold text-white shrink-0 ${colorOf(s.id)}`}>{initials(s.name)}</span>
                    <span className="flex-1 min-w-0">
                      <b className="text-gray-900 dark:text-white block truncate">{s.name}</b>
                      <span className="block text-xs text-gray-500">{s.role}</span>
                    </span>
                    <span className="hidden sm:block w-32 h-2 rounded-full bg-gray-100 dark:bg-zinc-800 overflow-hidden">
                      <span className="block h-full bg-emerald-600" style={{ width: `${s.pct}%` }} />
                    </span>
                    <b className="w-14 text-right text-gray-900 dark:text-white">{s.pct}%</b>
                    <span className={`w-28 text-xs font-bold ${s.signedAt ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>{s.signedAt ? `✓ Signed ${new Date(s.signedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "Waiting to sign"}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-gray-500 mt-2">No split sheet yet. Agree who gets what before you sell or license anything.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={pill} onClick={() => onOpen("splits")}>
              {o.sheet ? "Open split sheet" : "Set up the split"}
            </button>
            {o.me.isOwner && (
              <button type="button" className={`${pill} inline-flex items-center gap-1`} onClick={() => setImporting(true)} data-testid="open-import">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Import from a spreadsheet
              </button>
            )}
          </div>
        </section>

        <section className={`${card} p-4`} data-testid="ov-money">
          <h2 className="font-bold text-gray-900 dark:text-white">Money</h2>
          <p className="text-3xl font-bold mt-1 text-gray-900 dark:text-white">{gbp(o.money.totalPence)}</p>
          <p className="text-xs text-gray-500">
            earned by this {compose ? "track" : "song"} · licences {gbp(o.money.licencePence)} · shared merch {gbp(o.money.merchPence)}
          </p>
          {o.money.perUser.length > 0 ? (
            <ul className="mt-3 text-sm space-y-1">
              {o.money.perUser.map((p) => (
                <li key={p.id} className="flex justify-between gap-2">
                  <span className="truncate">{p.name}</span>
                  <b>{gbp(p.pence)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-gray-500">Nothing earned yet.</p>
          )}
          <p className="mt-2 text-[11px] text-gray-500">Paid by the signed split in force at each sale. Everyone in the room sees the same numbers.</p>
          <button type="button" className={`${pill} mt-3`} onClick={() => onOpen("license")}>
            License & earn
          </button>
        </section>

        <section className={`${card} p-4 lg:col-span-2`} data-testid="ov-parts">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-gray-900 dark:text-white">{compose ? "Stems & parts" : "Demos & stems"}</h2>
            <button type="button" className="text-xs text-emerald-700 dark:text-emerald-400 font-bold" onClick={() => onOpen(compose ? "parts" : "demos")}>
              Open {compose ? "Parts" : "Demos"} →
            </button>
          </div>
          {(compose ? o.parts : o.demos).length === 0 ? (
            <p className="text-sm text-gray-500 mt-2">Nothing uploaded yet.</p>
          ) : (
            <ul className="mt-2 text-sm divide-y divide-gray-100 dark:divide-zinc-800">
              {compose
                ? o.parts.map((p) => (
                    <li key={p.id} className="py-2 flex items-center gap-3">
                      <span className="w-7 h-7 rounded-full bg-emerald-600 grid place-items-center shrink-0">
                        <Play className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                      </span>
                      <b className="w-28 text-gray-900 dark:text-white">{p.part}</b>
                      <span className="text-gray-500 text-xs truncate flex-1">
                        {p.by} · v{p.version} · {ago(p.at)}
                      </span>
                      <Link href={`/create?template=stems&part=${p.id}`} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 shrink-0" aria-label={`Share the ${p.part}`}><Share2 className="w-3.5 h-3.5" aria-hidden="true" />Share</Link>
                    </li>
                  ))
                : o.demos.map((d) => (
                    <li key={d.id} className="py-2 flex items-center gap-3">
                      <Music2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                      <b className="text-gray-900 dark:text-white truncate">{d.title}</b>
                      <span className="text-gray-500 text-xs">
                        {d.by} · {ago(d.at)}
                      </span>
                    </li>
                  ))}
            </ul>
          )}
          <p className="mt-3 text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1">
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            Latest comments
          </p>
          {o.comments.length === 0 ? (
            <p className="text-xs text-gray-500 mt-1">No comments yet.</p>
          ) : (
            <ul className="mt-1 text-xs text-gray-600 dark:text-gray-400 space-y-1">
              {o.comments.map((c) => (
                <li key={c.id}>
                  <b>{c.by}</b>
                  {c.part || c.bar ? ` on ${[c.part, c.bar ? `bar ${c.bar}` : null].filter(Boolean).join(", ")}` : ""}: “{c.body}”
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${card} p-4`} data-testid="ov-merch">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-gray-900 dark:text-white">Linked merch</h2>
            <button type="button" className="text-xs text-emerald-700 dark:text-emerald-400 font-bold inline-flex items-center gap-0.5" onClick={() => setLinking(true)} data-testid="open-link-merch">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Link
            </button>
          </div>
          {o.merch.length === 0 ? (
            <p className="text-sm text-gray-500 mt-2">Sell merch for this {compose ? "track" : "song"}? Link it here so everyone can see how it&apos;s doing.</p>
          ) : (
            <ul className="mt-2 space-y-3">
              {o.merch.map((m) => (
                <li key={m.listingId} className="text-sm">
                  <div className="flex gap-3 items-center">
                    {m.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.coverUrl} alt="" className="w-12 h-12 rounded-lg object-cover" />
                    ) : (
                      <span className="w-12 h-12 rounded-lg bg-gray-900 grid place-items-center shrink-0">
                        <ShoppingBag className="w-5 h-5 text-white" aria-hidden="true" />
                      </span>
                    )}
                    <span className="min-w-0">
                      <b className="block truncate text-gray-900 dark:text-white">{m.title}</b>
                      <span className="block text-xs text-gray-500">
                        {gbp(m.pricePence)} · {m.sold} sold · {m.seller}&apos;s shop
                      </span>
                      <span className={`block text-xs font-semibold ${m.shared ? "text-emerald-700 dark:text-emerald-400" : "text-gray-500"}`}>{m.shared ? "Profit shared by the split" : "Profit kept by the seller"}</span>
                    </span>
                  </div>
                  {m.mine && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={pill}
                        disabled={!!busy}
                        onClick={() =>
                          m.shared
                            ? post(`/api/writers/${songId}/merch`, { listingId: m.listingId, action: "share_off" }, "share", "Sharing off for new sales. Earlier sales stay shared.")
                            : window.confirm("Share this item's profit with the writers by the signed split? It applies to sales from now on.") &&
                              post(`/api/writers/${songId}/merch`, { listingId: m.listingId, action: "share_on" }, "share", "Sharing on. Sales from now on are split by the signed split sheet.")
                        }
                      >
                        {m.shared ? "Stop sharing" : "Share profit by the split"}
                      </button>
                      <button type="button" className={pill} disabled={!!busy} onClick={() => post(`/api/writers/${songId}/merch`, { listingId: m.listingId, action: "unlink" }, "unlink", "Unlinked.")}>
                        Unlink
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-gray-500">The seller chooses whether an item&apos;s profit is shared by the split. It&apos;s off unless they turn it on.</p>
        </section>
      </div>

      {history && <SplitHistory songId={songId} onClose={() => setHistory(false)} />}
      {importing && (
        <ImportSplits
          songId={songId}
          onClose={() => setImporting(false)}
          onDone={(text) => {
            setImporting(false);
            setMsg({ ok: true, text });
            reload();
          }}
        />
      )}
      {linking && (
        <LinkMerch
          songId={songId}
          linked={o.merch.map((m) => m.listingId)}
          onClose={() => setLinking(false)}
          onLinked={() => {
            setLinking(false);
            setMsg({ ok: true, text: "Linked. Everyone in the room can see it." });
            reload();
          }}
        />
      )}
    </div>
  );
}

function LinkMerch({ songId, linked, onClose, onLinked }: { songId: string; linked: string[]; onClose: () => void; onLinked: () => void }) {
  const [items, setItems] = useState<{ id: string; title: string; pricePence: number; coverUrl: string | null }[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch(`/api/writers/${songId}/merch`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setItems(d.items ?? []))
      .catch(() => setItems([]));
  }, [songId]);
  async function link(id: string) {
    const r = await fetch(`/api/writers/${songId}/merch`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId: id, action: "link" }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) onLinked();
    else setErr(j.error || "Couldn't link it.");
  }
  const free = (items ?? []).filter((i) => !linked.includes(i.id));
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="link-merch-title">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-5" data-testid="link-merch">
        <div className="flex items-center justify-between">
          <h2 id="link-merch-title" className="text-lg font-bold text-gray-900 dark:text-white">
            Link your merch
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-1">Your active merch listings. Linking shows the item in the room; you choose separately whether to share its profit.</p>
        {items === null ? (
          <div className="h-24 animate-pulse" />
        ) : free.length === 0 ? (
          <p className="text-sm text-gray-500 mt-3">
            No merch to link. <Link href="/marketplace" className="underline font-semibold">Sell merch on the Marketplace</Link> first.
          </p>
        ) : (
          <ul className="mt-3 space-y-1 max-h-72 overflow-y-auto">
            {free.map((i) => (
              <li key={i.id} className="flex items-center gap-2 rounded-lg p-2 hover:bg-gray-50 dark:hover:bg-zinc-800 text-sm">
                <ShoppingBag className="w-4 h-4 text-gray-500" aria-hidden="true" />
                <span className="flex-1 min-w-0 truncate">
                  <b>{i.title}</b> · {gbp(i.pricePence)}
                </span>
                <button type="button" onClick={() => link(i.id)} className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Link
                </button>
              </li>
            ))}
          </ul>
        )}
        {err && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {err}
          </p>
        )}
      </div>
    </div>
  );
}
