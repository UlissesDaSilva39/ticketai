"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";

type Opt = { id: string; name: string };
const input = "w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";
const call = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
  const d = await r?.json().catch(() => ({}));
  return r?.ok ? { ok: true as const, d } : { ok: false as const, error: (d?.error as string) || "Something went wrong." };
};

export function NewContractForm({ orgId, slug, contacts, bookings, templates, initial, open: startOpen = false }: { orgId: string; slug: string; contacts: Opt[]; bookings: Opt[]; templates: Opt[]; initial?: { booking_id?: string; contact_id?: string; title?: string }; open?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [f, setF] = useState({ title: initial?.title ?? "", template: "performance", contact_id: initial?.contact_id ?? "", booking_id: initial?.booking_id ?? "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white"><Plus className="w-4 h-4" aria-hidden="true" />New contract</button>;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setMsg(""); const r = await call(`/api/orgs/${orgId}/contracts`, "POST", { ...f, contact_id: f.contact_id || null, booking_id: f.booking_id || null }); setBusy(false); if (!r.ok) return setMsg(r.error); router.push(`/workspace/${slug}/contracts/${r.d.id}`); }} className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 grid sm:grid-cols-2 gap-3">
      <label className="text-sm font-medium">Title *<input required maxLength={160} value={f.title} onChange={set("title")} placeholder="e.g. Fabric: 14 March performance" className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Start from<select value={f.template} onChange={set("template")} className={`mt-1 ${input}`}>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <label className="text-sm font-medium">With (contact)<select value={f.contact_id} onChange={set("contact_id")} className={`mt-1 ${input}`}><option value="">None</option>{contacts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="text-sm font-medium">For (booking)<select value={f.booking_id} onChange={set("booking_id")} className={`mt-1 ${input}`}><option value="">None</option>{bookings.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <p className="sm:col-span-2 text-xs text-gray-500">Templates fill in the names, date, venue and fee from the contact and booking. Anything we don&apos;t know is left in [square brackets] for you to fill in. Templates are a starting point, not legal advice.</p>
      <div className="sm:col-span-2 flex items-center gap-3">
        <button type="submit" disabled={busy} className="px-5 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60">{busy ? "Creating…" : "Create contract"}</button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm font-semibold text-gray-600">Cancel</button>
        {msg && <span role="alert" className="text-sm text-red-600">{msg}</span>}
      </div>
    </form>
  );
}

/** Edit the text. Saving never overwrites: it adds a new numbered version. */
export function ContractEditor({ orgId, id, body, version, wasSent }: { orgId: string; id: string; body: string; version: number; wasSent: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(body);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const changed = text.trimEnd() !== body.trimEnd();
  return (
    <form onSubmit={async (e) => { e.preventDefault(); if (wasSent && !confirm("This contract was sent. Saving a change puts it back to Draft (the sent version stays on record). Carry on?")) return; setBusy(true); setMsg(""); const r = await call(`/api/orgs/${orgId}/contracts/${id}/versions`, "POST", { body: text, note }); setBusy(false); if (!r.ok) return setMsg(r.error); setNote(""); setMsg(`Saved as version ${r.d.version}.`); router.refresh(); }} className="space-y-2">
      <label className="block text-sm font-medium">Contract text<textarea aria-label="Contract text" rows={20} maxLength={60000} value={text} onChange={(e) => setText(e.target.value)} className={`mt-1 ${input} font-mono text-[13px] leading-relaxed`} /></label>
      <div className="flex flex-wrap gap-2 items-end">
        <label className="flex-1 min-w-[220px] text-xs font-medium">What did you change? (optional)<input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Fee raised to £600 after call with Sam" className={`mt-1 ${input}`} /></label>
        <button type="submit" disabled={busy || !changed} className="px-5 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50">{busy ? "Saving…" : `Save as version ${version + 1}`}</button>
      </div>
      {msg && <p role="status" className={`text-sm ${msg.startsWith("Saved") ? "text-emerald-700" : "text-red-600"}`}>{msg}</p>}
    </form>
  );
}

export function ContractStatus({ orgId, id, version, canSign, sent }: { orgId: string; id: string; version: number; canSign: boolean; sent: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const go = async (status: string, q: string) => { if (!confirm(q)) return; const r = await call(`/api/orgs/${orgId}/contracts/${id}/status`, "POST", { status }); if (!r.ok) return setMsg(r.error); router.refresh(); };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!sent && <button type="button" onClick={() => go("sent", `Mark version ${version} as sent to the other side?`)} className="px-4 py-2 rounded-lg text-sm font-bold border border-blue-300 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950">Mark v{version} as sent</button>}
      {canSign && <button type="button" onClick={() => go("signed", `Mark version ${version} as signed by both sides? After this the contract is locked and can't be edited.`)} className="px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white">Mark v{version} as signed</button>}
      {canSign && <button type="button" onClick={() => go("cancelled", "Cancel this contract? It stays on record but can't be edited.")} className="px-3 py-2 text-sm font-semibold text-gray-600 hover:text-red-600">Cancel contract</button>}
      {msg && <span role="alert" className="text-sm text-red-600">{msg}</span>}
    </div>
  );
}

export function DeleteContract({ orgId, slug, id }: { orgId: string; slug: string; id: string }) {
  const router = useRouter();
  return <button type="button" onClick={async () => { if (!confirm("Delete this draft contract and all its versions? This can't be undone.")) return; const r = await call(`/api/orgs/${orgId}/contracts/${id}`, "DELETE"); if (r.ok) router.push(`/workspace/${slug}/contracts`); else alert(r.error); }} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-red-600"><Trash2 className="w-4 h-4" aria-hidden="true" />Delete draft</button>;
}
