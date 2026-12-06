"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, Clock, Download, FileSignature, Plus, X } from "lucide-react";
import type { Who } from "@/components/writers/Avatars";

export type AgreementRow = { id: string; template: "cowrite" | "arranger"; name: string; version: number; status: string; mine: boolean; sheetVersion: number | null; parties: number; signed: number; needsMe: boolean };
type Full = { id: string; template: "cowrite" | "arranger"; name: string; version: number; status: string; fields: Record<string, unknown>; mine: boolean; text: string; hash: string | null; parties: (Who & { label: string; signedAt: string | null })[] };

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const input = "rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-1.5 text-sm text-gray-900 dark:text-white";
const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-gray-100 text-gray-700" },
  pending: { label: "Waiting for signatures", cls: "bg-amber-100 text-amber-800" },
  signed: { label: "Signed by everyone", cls: "bg-emerald-100 text-emerald-800" },
  superseded: { label: "Replaced by a newer version", cls: "bg-gray-100 text-gray-500" },
};
const json = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function AgreementsTab({ songId, rows, sheetSigned, sheetVersion, writers, meId, openId, onChanged }: { songId: string; rows: AgreementRow[]; sheetSigned: boolean; sheetVersion: number | null; writers: Who[]; meId: string; openId: string | null; onChanged: () => void }) {
  const [open, setOpen] = useState<string | null>(openId);
  const [creating, setCreating] = useState<"cowrite" | "arranger" | null>(null);
  if (open) return <Viewer songId={songId} id={open} writers={writers} meId={meId} onBack={() => { setOpen(null); onChanged(); }} />;
  if (creating) return <Creator songId={songId} template={creating} writers={writers} meId={meId} onCancel={() => setCreating(null)} onCreated={(id) => { setCreating(null); setOpen(id); onChanged(); }} />;
  const live = rows.filter((r) => r.status !== "superseded");
  const old = rows.filter((r) => r.status === "superseded");
  return (
    <section className={`${card} p-5`} data-testid="agreements">
      <h2 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-1.5"><FileSignature className="w-5 h-5 text-emerald-600" aria-hidden="true" />Agreements</h2>
      <p className="text-sm text-gray-500">Made from GRID templates, filled in from this song, and signed by everyone in GRID.</p>
      <ul className="mt-3 space-y-2">
        {live.length === 0 && <li className="text-sm text-gray-500">No agreements yet.</li>}
        {live.map((r) => (
          <li key={r.id} className={`flex flex-wrap items-center gap-2 rounded-lg border p-3 ${r.needsMe ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-100 dark:border-zinc-800"}`} data-testid="agreement-row">
            <span className="flex-1 min-w-[10rem] text-sm"><b className="block text-gray-900 dark:text-white">{r.name} · v{r.version}</b><span className="text-xs text-gray-500">{r.status === "pending" ? `${r.signed} of ${r.parties} signed` : STATUS[r.status]?.label}{r.sheetVersion ? ` · split sheet v${r.sheetVersion}` : ""}</span></span>
            {r.needsMe && <span className="text-[10px] font-bold uppercase bg-emerald-600 text-white rounded px-1.5 py-0.5">Needs your signature</span>}
            <button type="button" onClick={() => setOpen(r.id)} className={`rounded-full text-xs font-bold px-3 py-1.5 ${r.needsMe ? "bg-emerald-600 text-white" : "border border-emerald-600 text-emerald-700 dark:text-emerald-400"}`}>{r.needsMe ? "Read & sign" : "Open"}</button>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-xs font-bold uppercase text-gray-500">New agreement from a template</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={!sheetSigned} onClick={() => setCreating("cowrite")} className="text-left rounded-xl border-2 border-dashed border-gray-300 dark:border-zinc-700 p-3 hover:border-emerald-500 disabled:opacity-50 disabled:hover:border-gray-300">
          <b className="flex items-center gap-1 text-sm text-gray-900 dark:text-white"><Plus className="w-4 h-4" aria-hidden="true" />Co-Writing &amp; Split Agreement</b>
          <span className="block text-xs text-gray-500 mt-0.5">{sheetSigned ? `Built from split sheet v${sheetVersion}. Needed to license the song on GRID.` : "Everyone needs to sign the split sheet first."}</span>
        </button>
        <button type="button" disabled={writers.length < 2} onClick={() => setCreating("arranger")} className="text-left rounded-xl border-2 border-dashed border-gray-300 dark:border-zinc-700 p-3 hover:border-emerald-500 disabled:opacity-50">
          <b className="flex items-center gap-1 text-sm text-gray-900 dark:text-white"><Plus className="w-4 h-4" aria-hidden="true" />Arranger Agreement</b>
          <span className="block text-xs text-gray-500 mt-0.5">{writers.length < 2 ? "Invite the arranger to the song first." : "A fee for an arrangement: buy-out or a writer share."}</span>
        </button>
      </div>
      {old.length > 0 && <details className="mt-4 text-sm"><summary className="cursor-pointer text-gray-600 dark:text-gray-400">Older versions ({old.length})</summary><ul className="mt-2 space-y-1">{old.map((r) => <li key={r.id}><button type="button" onClick={() => setOpen(r.id)} className="text-emerald-700 hover:underline text-xs">{r.name} v{r.version}</button></li>)}</ul></details>}
      <p className="mt-4 text-[11px] text-gray-500 flex items-start gap-1"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />Templates, not legal advice. Get a music lawyer to check big deals.</p>
    </section>
  );
}

type FormState = { outsideLimit: string; approvalPct: string; samples: string; arrangerId: string; work: string; deliverBy: string; format: string; fee: string; revisions: string; option: "buyout" | "share"; sharePct: string };
const blank = (writers: Who[], meId: string): FormState => ({ outsideLimit: "500", approvalPct: "75", samples: "", arrangerId: writers.find((w) => w.id !== meId)?.id ?? "", work: "", deliverBy: "", format: "Stems (WAV) and a score (PDF)", fee: "", revisions: "2", option: "buyout", sharePct: "10" });
const toFields = (t: "cowrite" | "arranger", f: FormState) => t === "cowrite"
  ? { outsideLimitPence: Math.round(Number(f.outsideLimit || 0) * 100), approvalPct: Number(f.approvalPct), samples: f.samples }
  : { arrangerId: f.arrangerId, work: f.work, deliverBy: f.deliverBy, format: f.format, feePence: Math.round(Number(f.fee || 0) * 100), revisions: Number(f.revisions), option: f.option, sharePct: Number(f.sharePct) };

function Fields({ t, f, set, writers }: { t: "cowrite" | "arranger"; f: FormState; set: (f: FormState) => void; writers: Who[] }) {
  if (t === "cowrite") return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Licences outside GRID need approval above (£)<input inputMode="decimal" value={f.outsideLimit} onChange={(e) => set({ ...f, outsideLimit: e.target.value.replace(/[^0-9.]/g, "") })} className={`${input} mt-1 w-full`} /></label>
      <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Approval needed from writers holding (%)<input inputMode="numeric" value={f.approvalPct} onChange={(e) => set({ ...f, approvalPct: e.target.value.replace(/\D/g, "") })} className={`${input} mt-1 w-full`} /></label>
      <label className="sm:col-span-2 text-sm font-semibold text-gray-800 dark:text-gray-200">Samples or third-party material (leave empty if none)<input maxLength={500} value={f.samples} onChange={(e) => set({ ...f, samples: e.target.value })} className={`${input} mt-1 w-full`} /></label>
    </div>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Arranger<select value={f.arrangerId} onChange={(e) => set({ ...f, arrangerId: e.target.value })} className={`${input} mt-1 w-full`}>{writers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Deliver by<input type="date" value={f.deliverBy} onChange={(e) => set({ ...f, deliverBy: e.target.value })} className={`${input} mt-1 w-full`} /></label>
      <label className="sm:col-span-2 text-sm font-semibold text-gray-800 dark:text-gray-200">What they&apos;ll deliver<input maxLength={300} value={f.work} onChange={(e) => set({ ...f, work: e.target.value })} placeholder="e.g. A string arrangement for the chorus and bridge" className={`${input} mt-1 w-full`} /></label>
      <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Format<input maxLength={120} value={f.format} onChange={(e) => set({ ...f, format: e.target.value })} className={`${input} mt-1 w-full`} /></label>
      <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Fee (£)<input inputMode="decimal" value={f.fee} onChange={(e) => set({ ...f, fee: e.target.value.replace(/[^0-9.]/g, "") })} className={`${input} mt-1 w-full`} /></label>
      <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Rounds of revisions<input inputMode="numeric" value={f.revisions} onChange={(e) => set({ ...f, revisions: e.target.value.replace(/\D/g, "") })} className={`${input} mt-1 w-full`} /></label>
      <fieldset className="text-sm sm:col-span-2"><legend className="font-semibold text-gray-800 dark:text-gray-200">Rights</legend>
        <label className="mt-1 flex items-start gap-2"><input type="radio" checked={f.option === "buyout"} onChange={() => set({ ...f, option: "buyout" })} className="mt-1" />Buy-out: the arranger gets the fee and a credit, no share of the song</label>
        <label className="mt-1 flex items-start gap-2"><input type="radio" checked={f.option === "share"} onChange={() => set({ ...f, option: "share" })} className="mt-1" />Writer share: the arranger also gets <input inputMode="decimal" value={f.sharePct} onChange={(e) => set({ ...f, sharePct: e.target.value.replace(/[^0-9.]/g, "") })} className={`${input} w-16 py-0.5`} aria-label="Arranger share %" />% of the song</label>
      </fieldset>
    </div>
  );
}

function Creator({ songId, template, writers, meId, onCancel, onCreated }: { songId: string; template: "cowrite" | "arranger"; writers: Who[]; meId: string; onCancel: () => void; onCreated: (id: string) => void }) {
  const [f, setF] = useState<FormState>(blank(writers, meId));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function create() {
    setBusy(true); setErr("");
    const r = await fetch(`/api/writers/${songId}/agreements`, json({ template, fields: toFields(template, f) })).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && j.id) onCreated(j.id); else setErr(j.error || "Couldn't create the agreement.");
  }
  return (
    <section className={`${card} p-5`} data-testid="agreement-creator">
      <div className="flex items-center justify-between"><h2 className="font-bold text-lg text-gray-900 dark:text-white">{template === "cowrite" ? "Co-Writing & Split Agreement" : "Arranger Agreement"}</h2><button type="button" onClick={onCancel} aria-label="Cancel" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button></div>
      <p className="text-sm text-gray-500 mb-3">{template === "cowrite" ? "The song, writers and shares are filled in from the signed split sheet. You'll see the full text before sending it." : "Everyone else in the song signs as a Commissioning Writer."}</p>
      <Fields t={template} f={f} set={setF} writers={writers} />
      {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
      <div className="mt-4 flex gap-2"><button type="button" onClick={create} disabled={busy} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 disabled:opacity-60">{busy ? "Creating…" : "Create draft and preview"}</button><button type="button" onClick={onCancel} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2">Cancel</button></div>
    </section>
  );
}

function Viewer({ songId, id, writers, meId, onBack }: { songId: string; id: string; writers: Who[]; meId: string; onBack: () => void }) {
  const [a, setA] = useState<Full | null>(null);
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState<FormState>(blank(writers, meId));
  const [typed, setTyped] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/writers/${songId}/agreements/${id}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setA(await r.json());
  }, [songId, id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  if (!a) return <div className={`${card} h-60 animate-pulse`} />;
  const me = a.parties.find((p) => p.id === meId);
  const patch = async (body: unknown, ok: string) => {
    setBusy("x"); setMsg(null);
    const r = await fetch(`/api/writers/${songId}/agreements/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (r?.ok) { setMsg({ ok: true, text: ok }); setEditing(false); void load(); } else setMsg({ ok: false, text: j.error || "Couldn't save." });
    return r?.ok;
  };
  async function sign() {
    setBusy("sign"); setMsg(null);
    const r = await fetch(`/api/writers/${songId}/agreements/${id}/sign`, json({ typedName: typed, agree, hash: a!.hash })).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (r?.ok) { setMsg({ ok: true, text: j.allSigned ? "Everyone has signed." : "Signed. Waiting for the others." }); void load(); } else setMsg({ ok: false, text: j.error || "Couldn't sign." });
  }
  const st = STATUS[a.status] ?? { label: a.status, cls: "bg-gray-100" };
  return (
    <section className={`${card} p-5`} data-testid="agreement-viewer">
      <button type="button" onClick={onBack} className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">← All agreements</button>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-lg text-gray-900 dark:text-white">{a.name} · v{a.version}</h2><span className={`text-xs font-bold rounded-full px-2 py-0.5 ${st.cls}`}>{st.label}</span></div>
      <ul className="mt-3 flex flex-wrap gap-2">{a.parties.map((p) => <li key={p.id} className={`text-xs rounded-full px-2.5 py-1 inline-flex items-center gap-1 ${p.signedAt ? "bg-emerald-50 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>{p.signedAt ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Clock className="w-3.5 h-3.5" aria-hidden="true" />}{p.name} · {p.label}</li>)}</ul>
      {editing ? (
        <div className="mt-4"><Fields t={a.template} f={f} set={setF} writers={writers} />
          <div className="mt-3 flex gap-2"><button type="button" disabled={!!busy} onClick={() => patch({ fields: toFields(a.template, f) }, "Draft updated.")} className="rounded-full bg-emerald-600 text-white text-sm font-bold px-4 py-2">Save changes</button><button type="button" onClick={() => setEditing(false)} className="rounded-full border border-gray-300 text-sm font-bold px-4 py-2">Cancel</button></div></div>
      ) : (
        <pre className="mt-4 max-h-[28rem] overflow-y-auto whitespace-pre-wrap rounded-lg bg-gray-50 dark:bg-zinc-800 p-4 text-[13px] leading-relaxed text-gray-800 dark:text-gray-200 font-sans" data-testid="agreement-text">{a.text}</pre>
      )}
      {a.status === "pending" && me && !me.signedAt && (
        <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-900/20 p-4" data-testid="agreement-sign">
          <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />I have read this agreement and agree to it.</label>
          <div className="mt-2 flex flex-wrap gap-2"><input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={120} placeholder="Type your full name" aria-label="Type your full name to sign the agreement" className={`${input} flex-1 min-w-[12rem]`} /><button type="button" onClick={sign} disabled={!!busy || !agree || typed.trim().length < 2} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 disabled:opacity-50">{busy === "sign" ? "Signing…" : "Sign agreement"}</button></div>
        </div>
      )}
      {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {a.status === "draft" && a.mine && !editing && <>
          <button type="button" disabled={!!busy} onClick={() => patch({ action: "send" }, "Sent to everyone to sign.")} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2">Send to everyone to sign</button>
          <button type="button" onClick={() => { const fl = a.fields; setF({ ...blank(writers, meId), outsideLimit: fl.outsideLimitPence !== undefined ? String(Number(fl.outsideLimitPence) / 100) : "500", approvalPct: String(fl.approvalPct ?? 75), samples: String(fl.samples ?? ""), arrangerId: String(fl.arrangerId ?? ""), work: String(fl.work ?? ""), deliverBy: String(fl.deliverBy ?? ""), format: String(fl.format ?? ""), fee: fl.feePence !== undefined ? String(Number(fl.feePence) / 100) : "", revisions: String(fl.revisions ?? 2), option: fl.option === "share" ? "share" : "buyout", sharePct: String(fl.sharePct ?? 10) }); setEditing(true); }} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2">Edit</button>
        </>}
        {(a.status === "draft" || a.status === "pending") && a.mine && <button type="button" disabled={!!busy} onClick={async () => { if (await patch({ action: "void" }, "Cancelled.")) onBack(); }} className="rounded-full border border-red-300 text-red-600 text-sm font-bold px-4 py-2">{a.status === "draft" ? "Delete draft" : "Cancel agreement"}</button>}
        <a href={`/api/writers/${songId}/agreements/${id}/pdf`} className="rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold px-4 py-2 inline-flex items-center gap-1"><Download className="w-4 h-4" aria-hidden="true" />PDF</a>
      </div>
      {a.hash && <p className="mt-3 text-[11px] text-gray-400 break-all">Fingerprint: {a.hash}</p>}
    </section>
  );
}
