"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Image as ImageIcon, Loader2, MessageSquare, PackageX, ShieldCheck, XCircle } from "lucide-react";
import { REASONS, caseRef, type OrderKind, type Reason } from "@/lib/problems/core";
import PhotoPicker, { type Picked } from "./PhotoPicker";

const ICON: Record<Reason, typeof PackageX> = { not_received: PackageX, not_as_described: AlertTriangle, damaged: ImageIcon, not_working: XCircle, other: MessageSquare };
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ReportForm({ kind, orderId, title, sellerName, amountPence, backHref }: { kind: OrderKind; orderId: string; title: string; sellerName: string; amountPence: number; backHref: string }) {
  const router = useRouter();
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const first = sellerName.split(" ")[0];

  async function submit() {
    setErr(null);
    if (!reason) return setErr("Choose what went wrong.");
    if (details.trim().length < 10) return setErr("Tell us a bit more (at least 10 characters).");
    setBusy(true);
    const r = await fetch("/api/problems", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ kind, orderId, reason, details, photos: photos.map((p) => p.path) }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (r?.ok && d?.caseNo) return router.push(`/problems/${caseRef(d.caseNo)}`);
    if (d?.caseNo) return router.push(`/problems/${caseRef(d.caseNo)}`);
    setBusy(false);
    setErr(d?.error || "Couldn't open the case. Please try again.");
  }

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5 max-w-2xl">
      <h1 className="text-xl font-bold text-gray-900 dark:text-white">Report a problem</h1>
      <p className="text-sm text-gray-500">{title} · from {sellerName} · {gbp(amountPence)}</p>
      <fieldset className="mt-4">
        <legend className="text-sm font-bold text-gray-900 dark:text-white">What went wrong?</legend>
        <div className="mt-2 grid sm:grid-cols-2 gap-2 text-sm" role="radiogroup">
          {REASONS.filter((r) => r.kinds.includes(kind)).map((r) => {
            const Icon = ICON[r.id];
            const on = reason === r.id;
            return (
              <button key={r.id} type="button" role="radio" aria-checked={on} onClick={() => setReason(r.id)} className={`flex items-center gap-2 rounded-lg border p-3 text-left ${on ? "border-2 border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 font-bold" : "border-gray-200 dark:border-zinc-700"}`}>
                <Icon className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />{r.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <label className="mt-4 block text-sm font-bold text-gray-900 dark:text-white">Tell us more
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={4} maxLength={3000} placeholder="What happened, and what would put it right?" className="mt-1 block w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-normal text-sm text-gray-900 dark:text-white" />
      </label>
      <p className="mt-4 text-sm font-bold text-gray-900 dark:text-white">Photos or screenshots <span className="font-normal text-gray-500">(up to 6, optional)</span></p>
      <div className="mt-2"><PhotoPicker value={photos} onChange={setPhotos} onError={setErr} /></div>
      <p className="mt-1 text-xs text-gray-500">Only you, {first} and the GRID team can see them.</p>
      <div className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-900 p-3 text-sm text-emerald-900 dark:text-emerald-200 space-y-1">
        <p className="font-bold flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" aria-hidden="true" />What happens next</p>
        <p>1. The {gbp(amountPence)} stays frozen. Nobody is paid while this is open.</p>
        <p>2. {first} has <b>24 hours</b> to reply with a refund, a fix or their side.</p>
        <p>3. If they don&apos;t, or you can&apos;t agree, a person at GRID decides, usually within 2 working days.</p>
      </div>
      {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={submit} disabled={busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold px-5 py-2.5 inline-flex items-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}Open case</button>
        <a href={backHref} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-5 py-2.5 text-gray-800 dark:text-gray-200">Cancel</a>
      </div>
    </div>
  );
}
