"use client";
import HelpLink from "@/components/help/HelpLink";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CalendarDays, Check, CircleCheck, Download, FileUp, Lock, MapPin, Paperclip, Send, ShieldCheck, Star } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AUTO_RELEASE_DAYS, CANCELLATION, ORDER_STATUS, SELLER_CONFIRM_HOURS, gbp, isCancellation } from "@/lib/services/catalog";

type FileOut = { name: string; size: number; url: string | null };
type Ev = { id: string; actor_id: string | null; kind: string; body: string | null; files: FileOut[]; created_at: string };
type Order = {
  id: string; seller_id: string; buyer_id: string; kind: "remote" | "onsite"; title: string; status: string; brief: string | null;
  price_pence: number; buyer_fee_pence: number; total_pence: number; paid_pence: number; refunded_pence: number; seller_fee_pence: number; seller_earn_pence: number;
  revisions_allowed: number; revisions_used: number; event_date: string | null; event_time: string | null; venue: string | null; hours: number | null;
  cancellation: string | null; due_at: string | null; auto_release_at: string | null; created_at: string; dispute_reason: string | null; resolution: string | null; listing_id: string | null;
};
type Data = { role: "buyer" | "seller"; order: Order; seller: { name: string } | null; buyer: { name: string } | null; review: { id?: string; rating: number; body: string | null; reply: string | null } | null; events: Ev[] };
type Upload = { path: string; name: string; size: number };

const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800";
const input = "w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const TONE = { amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300", emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300", gray: "bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-gray-300", red: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300", blue: "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300" };
const fmtDate = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function OrderView({ id }: { id: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(() => (sp.get("paid") === "cancelled" ? { ok: false, text: "Payment cancelled. You haven't been charged." } : null));
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Upload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [mode, setMode] = useState<"message" | "deliver" | "revision" | "dispute">("message");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/services/orders/${id}`, { cache: "no-store" });
    if (r.status === 401) return router.replace(`/login?redirect=/services/orders/${id}`);
    if (!r.ok) return setMissing(true);
    setData(await r.json());
  }, [id, router]);

  useEffect(() => {
    (async () => {
      const s = sp.get("session_id");
      if (sp.get("paid") === "1" && s) {
        await fetch("/api/services/orders/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionId: s }) });
        setNote({ ok: true, text: "Payment received. GRID holds it safely until the job is done." });
      }
      if (sp.get("paid")) router.replace(`/services/orders/${id}`, { scroll: false });
      await load();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setUploading(true);
    setNote(null);
    try {
      for (const f of Array.from(list).slice(0, 10 - files.length)) {
        const r = await fetch(`/api/services/orders/${id}/upload-url`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contentType: f.type, size: f.size, name: f.name }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Upload failed.");
        const { error } = await createClient().storage.from(d.bucket).uploadToSignedUrl(d.path, d.token, f, { contentType: f.type || "application/octet-stream" });
        if (error) throw new Error("Upload failed. Please try again.");
        setFiles((x) => [...x, { path: d.path, name: f.name, size: f.size }]);
      }
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "Upload failed." });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function act(action: string, extra: Record<string, unknown> = {}, confirmText?: string) {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(action);
    setNote(null);
    const r = await fetch(`/api/services/orders/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const d = await r.json().catch(() => ({}));
    setBusy("");
    if (d.url) return void (window.location.href = d.url);
    if (!r.ok) return setNote({ ok: false, text: d.error || "Something went wrong." });
    setText("");
    setFiles([]);
    setMode("message");
    await load();
  }

  if (missing) return <div className="min-h-[60vh] grid place-items-center text-gray-600 dark:text-gray-400">Order not found.</div>;
  if (!data) return <div className="min-h-screen bg-gray-50 dark:bg-zinc-950" aria-busy="true" />;
  const { order: o, role } = data;
  const st = ORDER_STATUS[o.status] ?? { label: o.status, tone: "gray" as const };
  const other = role === "seller" ? data.buyer?.name : data.seller?.name;
  const owes = o.kind === "onsite" && o.paid_pence > 0 && o.paid_pence < o.total_pence;
  const canDecline = role === "seller" && ["in_progress", "booked", "awaiting_balance"].includes(o.status) && (o.kind === "remote" || Date.now() - new Date(o.created_at).getTime() < SELLER_CONFIRM_HOURS * 3600000);
  const canDispute = ["in_progress", "delivered", "revision", "booked", "awaiting_balance", "performed"].includes(o.status);
  const closed = ["completed", "cancelled", "refunded"].includes(o.status);
  const eventPassed = !!o.event_date && new Date(`${o.event_date}T00:00:00`) <= new Date();
  const policy = isCancellation(o.cancellation) ? CANCELLATION[o.cancellation] : null;
  const composeLabel = { message: "Send message", deliver: "Deliver work", revision: "Request revision", dispute: "Report problem" }[mode];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-5">
        <Link href="/services/dashboard" className="text-xs font-semibold text-gray-500 hover:text-emerald-600">← Seller dashboard &amp; orders</Link>
        {note && <p role={note.ok ? "status" : "alert"} className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${note.ok ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-900 dark:text-emerald-200" : "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300"}`}>{note.ok && <CircleCheck className="w-5 h-5 text-emerald-600" aria-hidden="true" />} {note.text}</p>}

        <header className={`${card} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-500">{role === "seller" ? `Order from ${other}` : `Order with ${other}`} · {o.kind === "onsite" ? "On-site booking" : "Remote job"}</p>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{o.title}</h1>
            </div>
            <span className={`px-3 py-1.5 rounded-full text-sm font-bold ${TONE[st.tone]}`}>{st.label}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 mt-5 text-sm">
            <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3">
              <p className="text-xs text-gray-500">{role === "seller" ? "You'll receive" : "Total"}</p>
              <p className="font-bold text-gray-900 dark:text-white text-lg">{role === "seller" ? gbp(o.status === "completed" || o.status === "cancelled" ? o.seller_earn_pence : o.price_pence - o.seller_fee_pence) : gbp(o.total_pence)}</p>
              <p className="text-xs text-gray-500">{role === "buyer" ? `Paid ${gbp(o.paid_pence)}${o.refunded_pence ? ` · refunded ${gbp(o.refunded_pence)}` : ""}` : `After GRID's ${Math.round((o.seller_fee_pence / o.price_pence) * 100)}% fee`}</p>
            </div>
            {o.kind === "onsite" ? (
              <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3">
                <p className="text-xs text-gray-500 inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" aria-hidden="true" /> Event</p>
                <p className="font-bold text-gray-900 dark:text-white">{o.event_date ? new Date(`${o.event_date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "—"}{o.event_time ? ` · ${o.event_time}` : ""}</p>
                <p className="text-xs text-gray-500 inline-flex items-center gap-1"><MapPin className="w-3 h-3" aria-hidden="true" /> {o.venue}{o.hours ? ` · ${o.hours} h` : ""}</p>
              </div>
            ) : (
              <div className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3">
                <p className="text-xs text-gray-500">Delivery</p>
                <p className="font-bold text-gray-900 dark:text-white">{o.due_at ? `Due ${new Date(o.due_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "Starts once paid"}</p>
                <p className="text-xs text-gray-500">Revisions used {o.revisions_used} of {o.revisions_allowed}</p>
              </div>
            )}
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3">
              <p className="text-xs text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> Payment protection <HelpLink id="held-payment" label="How it works" className="ml-1" /></p>
              <p className="text-sm text-emerald-900 dark:text-emerald-200">{closed ? "This order is closed." : `GRID holds the money. It's released when the buyer approves, or ${AUTO_RELEASE_DAYS} days after ${o.kind === "onsite" ? "the gig" : "delivery"} if no problem is reported.`}</p>
            </div>
          </div>
          {o.status === "disputed" && <p className="mt-4 flex gap-2 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 p-3 text-sm"><AlertTriangle className="w-4 h-4 flex-none mt-0.5" aria-hidden="true" /> A problem was reported: &ldquo;{o.dispute_reason}&rdquo;. The payment is frozen while GRID reviews it, usually within 2 working days.</p>}
          {o.resolution && <p className="mt-4 rounded-xl bg-gray-50 dark:bg-zinc-800 p-3 text-sm text-gray-700 dark:text-gray-300">{o.resolution}</p>}

          {/* Actions */}
          <div className="flex flex-wrap gap-2 mt-5">
            {role === "buyer" && ["delivered", "performed"].includes(o.status) && (
              <button type="button" disabled={!!busy} onClick={() => act("approve", {}, "Approve and release payment to the seller?")} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"><Check className="w-4 h-4" aria-hidden="true" /> Approve &amp; release payment</button>
            )}
            {role === "buyer" && o.status === "delivered" && o.revisions_used < o.revisions_allowed && <button type="button" onClick={() => setMode("revision")} className="px-5 py-2.5 rounded-full font-bold border border-gray-300 dark:border-zinc-700 hover:border-emerald-500">Request a revision</button>}
            {role === "buyer" && owes && ["booked", "awaiting_balance"].includes(o.status) && (
              <button type="button" disabled={!!busy} onClick={() => act("pay_balance")} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"><Lock className="w-4 h-4" aria-hidden="true" /> Pay balance {gbp(o.total_pence - o.paid_pence)}</button>
            )}
            {role === "seller" && ["in_progress", "revision"].includes(o.status) && <button type="button" onClick={() => setMode("deliver")} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700"><FileUp className="w-4 h-4" aria-hidden="true" /> Deliver work</button>}
            {role === "seller" && o.status === "booked" && eventPassed && !owes && <button type="button" disabled={!!busy} onClick={() => act("performed")} className="px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60">Mark the gig as done</button>}
            {role === "buyer" && o.kind === "onsite" && ["booked", "awaiting_balance"].includes(o.status) && policy && (
              <button type="button" disabled={!!busy} onClick={() => act("cancel", {}, `Cancel this booking? ${policy.label} policy: ${policy.text}`)} className="px-5 py-2.5 rounded-full font-bold border border-gray-300 dark:border-zinc-700 hover:border-red-500 hover:text-red-600">Cancel booking</button>
            )}
            {canDecline && <button type="button" disabled={!!busy} onClick={() => act("decline", {}, "Decline this order? The buyer gets a full refund.")} className="px-5 py-2.5 rounded-full font-bold border border-gray-300 dark:border-zinc-700 hover:border-red-500 hover:text-red-600">Decline &amp; refund</button>}
            {canDispute && role === "buyer" && <Link href={`/problems/new?kind=service&id=${o.id}`} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"><AlertTriangle className="w-4 h-4" aria-hidden="true" /> Report a problem</Link>}
            {canDispute && role !== "buyer" && <button type="button" onClick={() => setMode("dispute")} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"><AlertTriangle className="w-4 h-4" aria-hidden="true" /> Report a problem</button>}
            {canDispute && <HelpLink id="report" label="What happens when I report?" className="self-center" />}
          </div>
        </header>

        <div className="grid gap-5 lg:grid-cols-[1fr_300px] items-start">
          <section className={`${card} p-5 sm:p-6`} aria-label="Timeline">
            <h2 className="font-bold text-gray-900 dark:text-white">Timeline</h2>
            {o.brief && <p className="mt-3 rounded-xl bg-gray-50 dark:bg-zinc-800 p-3 text-sm text-gray-800 dark:text-gray-200 whitespace-pre-line"><strong>Brief:</strong> {o.brief}</p>}
            <ol className="mt-4 space-y-4">
              {data.events.map((e) => {
                const mine = (role === "seller" && e.actor_id === o.seller_id) || (role === "buyer" && e.actor_id === o.buyer_id);
                const who = !e.actor_id ? "GRID" : e.actor_id === o.seller_id ? data.seller?.name : data.buyer?.name;
                const system = ["paid", "approved", "auto_released", "resolved", "refund", "cancelled", "declined", "reminder", "created"].includes(e.kind);
                return (
                  <li key={e.id} className={`flex ${system ? "justify-center" : mine ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm ${system ? "bg-gray-50 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 text-center" : e.kind === "dispute" ? "bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200" : e.kind === "delivery" ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-950 dark:text-emerald-100 border border-emerald-200 dark:border-emerald-800" : mine ? "bg-emerald-600 text-white" : "bg-gray-100 dark:bg-zinc-800 text-gray-900 dark:text-gray-100"}`}>
                      <p className={`text-[11px] font-bold uppercase tracking-wide mb-1 ${mine && !system && e.kind === "message" ? "text-emerald-100" : "opacity-70"}`}>{e.kind === "message" ? who : `${e.kind.replace("_", " ")} · ${who}`} · {fmtDate(e.created_at)}</p>
                      {e.body && <p className="whitespace-pre-line break-words">{e.body}</p>}
                      {e.files.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {e.files.map((f, i) => (
                            <li key={i}>
                              {f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold underline"><Download className="w-4 h-4" aria-hidden="true" /> {f.name} <span className="opacity-70">({kb(f.size)})</span></a> : <span>{f.name}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>

            {!closed && o.status !== "pending_payment" && (
              <div className="mt-6 border-t border-gray-100 dark:border-zinc-800 pt-4 space-y-3">
                <div className="flex flex-wrap gap-2 text-xs font-bold">
                  {(["message", ...(role === "seller" && ["in_progress", "revision"].includes(o.status) ? ["deliver"] : []), ...(role === "buyer" && o.status === "delivered" && o.revisions_used < o.revisions_allowed ? ["revision"] : []), ...(canDispute ? ["dispute"] : [])] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setMode(m as typeof mode)} className={`px-3 py-1.5 rounded-full border ${mode === m ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300 dark:border-zinc-700 text-gray-600 dark:text-gray-300"}`}>
                      {{ message: "Message", deliver: "Deliver", revision: "Revision", dispute: "Report a problem" }[m as string]}
                    </button>
                  ))}
                </div>
                <label htmlFor="o-text" className="sr-only">{composeLabel}</label>
                <textarea id="o-text" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={4000} className={input} placeholder={mode === "dispute" ? "What went wrong? GRID will freeze the payment and review it." : mode === "deliver" ? "Notes for the buyer (attach your files below)" : mode === "revision" ? "What should be changed?" : `Message ${other}…`} />
                {(mode === "message" || mode === "deliver") && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input ref={fileRef} type="file" multiple className="sr-only" aria-label="Attach files" onChange={(e) => upload(e.target.files)} />
                    <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 hover:border-emerald-500 disabled:opacity-60"><Paperclip className="w-4 h-4" aria-hidden="true" /> {uploading ? "Uploading…" : "Attach files"}</button>
                    {files.map((f) => <span key={f.path} className="px-2.5 py-1 rounded-full bg-gray-100 dark:bg-zinc-800 text-xs">{f.name}</span>)}
                    <span className="text-xs text-gray-500">Audio, ZIP, PDF or images, up to 50 MB each. Private to you two.</span>
                  </div>
                )}
                <button
                  type="button"
                  disabled={!!busy || uploading || (!text.trim() && !files.length)}
                  onClick={() => act(mode === "message" ? "message" : mode, { body: text, files })}
                  className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-white disabled:opacity-50 ${mode === "dispute" ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"}`}
                >
                  <Send className="w-4 h-4" aria-hidden="true" /> {busy ? "Sending…" : composeLabel}
                </button>
              </div>
            )}
          </section>

          <aside className="space-y-4">
            {o.status === "completed" && (role === "buyer" || data.review) && <ReviewBox orderId={o.id} role={role} review={data.review} sellerName={data.seller?.name ?? "the seller"} onDone={load} />}
            <div className={`${card} p-5 text-sm space-y-2`}>
              <p className="font-bold text-gray-900 dark:text-white">Price breakdown</p>
              <div className="flex justify-between text-gray-600 dark:text-gray-400"><span>Service</span><span>{gbp(o.price_pence)}</span></div>
              {role === "buyer" ? (
                <div className="flex justify-between text-gray-600 dark:text-gray-400"><span>GRID service fee</span><span>{gbp(o.buyer_fee_pence)}</span></div>
              ) : (
                <div className="flex justify-between text-gray-600 dark:text-gray-400"><span>GRID fee</span><span>−{gbp(o.seller_fee_pence)}</span></div>
              )}
              <div className="flex justify-between font-bold text-gray-900 dark:text-white border-t border-gray-100 dark:border-zinc-800 pt-2"><span>{role === "buyer" ? "Total" : "You receive"}</span><span>{gbp(role === "buyer" ? o.total_pence : o.price_pence - o.seller_fee_pence)}</span></div>
            </div>
            {policy && <div className={`${card} p-5 text-sm`}><p className="font-bold text-gray-900 dark:text-white">{policy.label} cancellation</p><p className="text-gray-600 dark:text-gray-400 mt-1">{policy.text}</p></div>}
            <div className={`${card} p-5 text-sm text-gray-600 dark:text-gray-400`}>
              Keep all messages and payments on GRID. If someone asks you to pay outside GRID, <strong>don&apos;t</strong>: report it and we&apos;ll help.
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function ReviewBox({ orderId, role, review, sellerName, onDone }: { orderId: string; role: "buyer" | "seller"; review: Data["review"]; sellerName: string; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [reply, setReply] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function post(url: string, payload: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "Couldn't save.");
    onDone();
  }
  const stars = (n: number) => <span className="inline-flex" aria-label={`${n} out of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`w-4 h-4 ${i <= n ? "fill-amber-400 text-amber-400" : "text-gray-300 dark:text-zinc-600"}`} aria-hidden="true" />)}</span>;
  return (
    <div id="review" className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 text-sm space-y-3">
      <p className="font-bold text-gray-900 dark:text-white">{review ? "Review" : `How was ${sellerName}?`}</p>
      {review ? (
        <>
          {stars(review.rating)}
          {review.body && <p className="text-gray-700 dark:text-gray-300 whitespace-pre-line">{review.body}</p>}
          {review.reply ? <p className="pl-3 border-l-2 border-emerald-500 text-gray-600 dark:text-gray-400"><strong>Reply:</strong> {review.reply}</p> : role === "seller" && review.id && (
            <div className="space-y-2">
              <label htmlFor="rv-reply" className="sr-only">Reply to this review</label>
              <textarea id="rv-reply" value={reply} onChange={(e) => setReply(e.target.value)} rows={2} maxLength={1000} placeholder="Thank the buyer or respond (shown publicly)" className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950" />
              <button type="button" disabled={busy || reply.trim().length < 2} onClick={() => post(`/api/services/reviews/${review.id}`, { reply })} className="px-4 py-2 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">Post reply</button>
            </div>
          )}
        </>
      ) : (
        <>
          <div role="radiogroup" aria-label="Rating" className="flex gap-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i} star${i > 1 ? "s" : ""}`} onClick={() => setRating(i)} className="p-0.5">
                <Star className={`w-7 h-7 ${i <= rating ? "fill-amber-400 text-amber-400" : "text-gray-300 dark:text-zinc-600"}`} aria-hidden="true" />
              </button>
            ))}
          </div>
          <label htmlFor="rv-body" className="sr-only">Your review</label>
          <textarea id="rv-body" value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={2000} placeholder="What was it like working with them?" className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950" />
          <button type="button" disabled={busy || !rating} onClick={() => post(`/api/services/orders/${orderId}/review`, { rating, body })} className="w-full py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">Post review</button>
          <p className="text-xs text-gray-500">Reviews are public and verified: only buyers who completed an order can leave one.</p>
        </>
      )}
      {err && <p role="alert" className="text-red-700 dark:text-red-400">{err}</p>}
    </div>
  );
}
