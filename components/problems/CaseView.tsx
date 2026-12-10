"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Clock, FileText, Loader2, RefreshCw, ShieldCheck, Undo2 } from "lucide-react";
import { KIND_LABEL, caseRef, nextUp, reasonLabel, timeLeft, trackerStep, type OrderKind } from "@/lib/problems/core";
import PhotoPicker, { type Picked } from "./PhotoPicker";

export type CaseData = {
  c: { case_no: number; order_kind: OrderKind; title: string; amount_pence: number; reason: string; status: string; seller_due_at: string; buyer_due_at: string | null; escalated_at: string | null; offer: { pence: number; note: string } | null; outcome: string | null; outcome_note: string | null; resolved_at: string | null; created_at: string };
  role: "buyer" | "seller" | "grid";
  buyerName: string; sellerName: string; orderHref: string; outcome: string; reviewBy: string | null;
  events: { id: string; role: string; kind: string; body: string | null; created_at: string; photoUrls: string[] }[];
};

const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Tracker({ c }: { c: CaseData["c"] }) {
  const at = trackerStep(c);
  const steps: [string, string | null][] = [
    ["Submitted", when(c.created_at)],
    [c.status === "awaiting_buyer" ? "Waiting for buyer" : "Waiting for seller", c.status === "awaiting_seller" ? `Reply due by ${when(c.seller_due_at)}` : c.status === "awaiting_buyer" && c.buyer_due_at ? `Answer due by ${when(c.buyer_due_at)}` : null],
    ["Under review by GRID", c.escalated_at ? when(c.escalated_at) : null],
    [c.status === "closed" ? "Closed" : "Resolved", c.resolved_at ? when(c.resolved_at) : null],
  ];
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Case progress">
      {steps.map(([t, s], i) => (
        <li key={i} className="text-center" aria-current={i === at ? "step" : undefined}>
          <span className={`mx-auto grid h-8 w-8 place-items-center rounded-full text-sm font-bold ${i < at || (i === 3 && at === 3) ? "bg-emerald-600 text-white" : i === at ? "bg-amber-400 text-gray-900 ring-4 ring-amber-100 dark:ring-amber-900/40" : "bg-gray-100 dark:bg-zinc-800 text-gray-400"}`}>{i < at || (i === 3 && at === 3) ? <Check className="w-4 h-4" /> : i + 1}</span>
          <span className={`mt-1 block text-xs font-bold ${i <= at ? "text-gray-900 dark:text-white" : "text-gray-400"}`}>{t}</span>
          {s && i <= at && <span className="block text-[11px] text-gray-500">{s}</span>}
        </li>
      ))}
    </ol>
  );
}

export function Timeline({ d }: { d: CaseData }) {
  const label = (r: string) => (r === "buyer" ? (d.role === "buyer" ? "You" : d.buyerName) : r === "seller" ? (d.role === "seller" ? "You" : d.sellerName) : "GRID");
  const sub = (r: string) => (r === "buyer" ? "buyer" : r === "seller" ? "seller" : r === "grid" ? "team" : "update");
  return (
    <ul className="space-y-3" data-testid="case-timeline">
      {d.events.map((e) => (
        <li key={e.id} className="flex gap-3">
          <span className={`h-8 w-8 shrink-0 rounded-full grid place-items-center text-[11px] font-bold ${e.role === "buyer" ? "bg-emerald-100 text-emerald-800" : e.role === "seller" ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-800"}`}>{label(e.role).slice(0, 2).toUpperCase()}</span>
          <div className="flex-1 min-w-0 rounded-xl border border-gray-200 dark:border-zinc-800 p-3 text-sm">
            <p className="text-xs text-gray-500"><b className="text-gray-900 dark:text-white">{label(e.role)}</b> · {sub(e.role)} · {when(e.created_at)}</p>
            {e.body && <p className="mt-1 text-gray-800 dark:text-gray-200 whitespace-pre-line break-words">{e.body}</p>}
            {e.photoUrls.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{e.photoUrls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Evidence" className="h-16 w-16 rounded object-cover bg-gray-100" /></a>)}</div>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function CaseView({ d }: { d: CaseData }) {
  const router = useRouter();
  const { c, role } = d;
  const open = ["awaiting_seller", "awaiting_buyer", "under_review"].includes(c.status);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [mode, setMode] = useState<null | "offer" | "side" | "refund">(null);
  const [pounds, setPounds] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const nu = nextUp(c, role === "grid" ? "grid" : role, d.sellerName.split(" ")[0], d.buyerName.split(" ")[0]);
  const due = c.status === "awaiting_seller" ? timeLeft(c.seller_due_at) : null;

  async function go(action: string, extra: Record<string, unknown> = {}) {
    setErr(null);
    setBusy(action);
    const r = await fetch(`/api/problems/${caseRef(c.case_no)}`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action, body: text, photos: photos.map((p) => p.path), ...extra }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(null);
    if (!r?.ok) return setErr(j?.error || "Something went wrong. Please try again.");
    setText(""); setPhotos([]); setMode(null); setPounds("");
    router.refresh();
  }

  const btn = "rounded-full px-4 py-2 text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-60";
  const primary = `${btn} bg-emerald-600 hover:bg-emerald-700 text-white`;
  const ghost = `${btn} border border-gray-300 dark:border-zinc-700 text-gray-800 dark:text-gray-200`;
  const spin = (a: string) => busy === a && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />;

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-gray-500">CASE {caseRef(c.case_no)} · {KIND_LABEL[c.order_kind]}</p>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">{c.title}: {reasonLabel(c.reason).toLowerCase()}</h1>
            <p className="text-sm text-gray-500">{role === "buyer" ? `Seller: ${d.sellerName}` : `Buyer: ${d.buyerName}`} · {gbp(c.amount_pence)} {open ? "frozen" : ""} · <Link href={d.orderHref} className="font-semibold text-emerald-700 dark:text-emerald-400">View order</Link></p>
          </div>
          <span data-testid="case-status" className={`rounded-full text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 ${!open ? "bg-emerald-100 text-emerald-900" : nu.urgent ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}><Clock className="w-3.5 h-3.5" aria-hidden="true" />{open ? nu.text : d.outcome}</span>
        </div>
        <div className="mt-5"><Tracker c={c} /></div>
        {!open && c.outcome_note && <p className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3 text-sm text-emerald-900 dark:text-emerald-200"><b>{d.outcome}.</b> {c.outcome_note}</p>}
        {c.status === "under_review" && <p className="mt-4 rounded-xl bg-gray-50 dark:bg-zinc-800 p-3 text-sm text-gray-700 dark:text-gray-300 flex gap-2"><ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" aria-hidden="true" />A person at GRID is reviewing this case{d.reviewBy ? ` and aims to decide by ${when(d.reviewBy)}` : ""}. You can still add messages and photos.</p>}
      </div>

      {role === "seller" && c.status === "awaiting_seller" && (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5">
          <div className={`rounded-xl border-2 p-3 text-sm flex items-start gap-2 ${due?.overdue ? "border-red-300 bg-red-50 text-red-900" : "border-amber-300 bg-amber-50 text-amber-900"}`}><Clock className="w-4 h-4 mt-0.5" aria-hidden="true" /><span><b>Reply by {when(c.seller_due_at)} ({due?.text}).</b> If you don&apos;t, the case goes to the GRID team, who decide using what&apos;s here.</span></div>
          <div className="mt-4 grid sm:grid-cols-3 gap-3 text-sm">
            {([["refund", Undo2, "Refund in full", `${gbp(c.amount_pence)} back to the buyer now. Case closed.`], ["offer", RefreshCw, "Offer a fix", "Partial refund, replacement or repair. The buyer accepts or asks GRID."], ["side", FileText, "Share your side", "Explain and add photos or proof of sending. GRID reviews it."]] as const).map(([m, Icon, t, s]) => (
              <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className={`rounded-xl border p-3 text-left ${mode === m ? "border-2 border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                <Icon className="w-5 h-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" /><b className="block mt-1 text-gray-900 dark:text-white">{t}</b><span className="text-gray-600 dark:text-gray-400">{s}</span>
              </button>
            ))}
          </div>
          {mode === "refund" && <div className="mt-4 space-y-2"><textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="A short note for the buyer (optional)" className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm" /><button type="button" disabled={!!busy} onClick={() => go("refund_full")} className={primary}>{spin("refund_full")}Refund {gbp(c.amount_pence)} now</button></div>}
          {mode === "offer" && <div className="mt-4 space-y-2"><label className="block text-sm font-bold text-gray-900 dark:text-white">Refund amount (£)<input inputMode="decimal" value={pounds} onChange={(e) => setPounds(e.target.value.replace(/[^0-9.]/g, ""))} className="mt-1 block w-40 rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-normal" placeholder="e.g. 25" /></label><textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Explain your offer to the buyer" className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm" /><button type="button" disabled={!!busy} onClick={() => go("offer", { pence: Math.round(Number(pounds) * 100) })} className={primary}>{spin("offer")}Send offer</button></div>}
          {mode === "side" && <div className="mt-4 space-y-2"><textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="What happened? Add proof of sending, the file you delivered, photos…" className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm" /><PhotoPicker value={photos} onChange={setPhotos} onError={setErr} /><button type="button" disabled={!!busy} onClick={() => go("share_side")} className={primary}>{spin("share_side")}Send to GRID</button></div>}
        </div>
      )}

      {role === "buyer" && c.status === "awaiting_buyer" && c.offer && (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border-2 border-emerald-300 shadow-sm p-5 text-sm">
          <p className="font-bold text-gray-900 dark:text-white">{d.sellerName.split(" ")[0]} offered a refund of {gbp(c.offer.pence)}</p>
          <p className="mt-1 text-gray-700 dark:text-gray-300">&ldquo;{c.offer.note}&rdquo;</p>
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={!!busy} onClick={() => go("accept_offer")} className={primary}>{spin("accept_offer")}Accept {gbp(c.offer.pence)} refund</button><button type="button" disabled={!!busy} onClick={() => go("ask_grid")} className={ghost}>{spin("ask_grid")}Ask GRID to decide</button></div>
        </div>
      )}
      {role === "seller" && c.status === "awaiting_buyer" && c.offer && <p className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3 text-sm text-gray-700 dark:text-gray-300">You offered a refund of {gbp(c.offer.pence)}. Waiting for {d.buyerName.split(" ")[0]} to accept or ask GRID to decide.</p>}

      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5">
        <h2 className="font-bold text-gray-900 dark:text-white mb-3">Timeline</h2>
        <Timeline d={d} />
        {open && (
          <div className="mt-4 border-t border-gray-100 dark:border-zinc-800 pt-4 space-y-2">
            <label htmlFor="case-msg" className="text-sm font-bold text-gray-900 dark:text-white">Add a message or photo</label>
            <textarea id="case-msg" value={mode ? "" : text} onChange={(e) => { setMode(null); setText(e.target.value); }} rows={2} className="w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm" />
            {!mode && <PhotoPicker value={photos} onChange={setPhotos} onError={setErr} />}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy} onClick={() => go("message")} className={ghost}>{spin("message")}Send</button>
              {role === "buyer" && <button type="button" disabled={!!busy} onClick={() => go("close")} className={`${ghost} text-gray-500`}>{spin("close")}Close the case (problem solved)</button>}
            </div>
          </div>
        )}
        {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
      </div>
    </div>
  );
}
