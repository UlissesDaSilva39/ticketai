"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Plus, Trash2 } from "lucide-react";
import { CONTACT_KINDS, CONTACT_STATUS, LOG_KINDS, PRIORITIES, TASK_STATUS } from "@/lib/orgs/crm";

type Person = { id: string; name: string };
const input = "w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";
const call = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
  const d = await r?.json().catch(() => ({}));
  return r?.ok ? { ok: true as const, d } : { ok: false as const, error: (d?.error as string) || "Something went wrong." };
};

export type ContactInit = { id?: string; name?: string; company?: string | null; kind?: string; status?: string; email?: string | null; phone?: string | null; city?: string | null; website?: string | null; tags?: string[]; notes?: string | null; owner_id?: string | null };

export function ContactForm({ orgId, slug, team, initial, open: startOpen = false }: { orgId: string; slug: string; team: Person[]; initial?: ContactInit; open?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen || !!initial?.id);
  const [f, setF] = useState({ name: initial?.name ?? "", company: initial?.company ?? "", kind: initial?.kind ?? "venue", status: initial?.status ?? "lead", email: initial?.email ?? "", phone: initial?.phone ?? "", city: initial?.city ?? "", website: initial?.website ?? "", tags: (initial?.tags ?? []).join(", "), notes: initial?.notes ?? "", owner_id: initial?.owner_id ?? "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white"><Plus className="w-4 h-4" aria-hidden="true" />Add contact</button>;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setMsg(""); const r = await call(initial?.id ? `/api/orgs/${orgId}/contacts/${initial.id}` : `/api/orgs/${orgId}/contacts`, initial?.id ? "PATCH" : "POST", { ...f, owner_id: f.owner_id || null }); setBusy(false); if (!r.ok) return setMsg(r.error); if (initial?.id) { setMsg("Saved."); router.refresh(); } else router.push(`/workspace/${slug}/contacts/${r.d.id}`); }} className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 grid sm:grid-cols-3 gap-3">
      <label className="text-sm font-medium">Name *<input required maxLength={120} value={f.name} onChange={set("name")} className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Company<input maxLength={120} value={f.company} onChange={set("company")} className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Type<select value={f.kind} onChange={set("kind")} className={`mt-1 ${input}`}>{CONTACT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
      <label className="text-sm font-medium">Email<input type="email" maxLength={200} value={f.email} onChange={set("email")} className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Phone<input maxLength={40} value={f.phone} onChange={set("phone")} className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">City<input maxLength={80} value={f.city} onChange={set("city")} className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Website<input maxLength={300} value={f.website} onChange={set("website")} placeholder="https://" className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Stage<select value={f.status} onChange={set("status")} className={`mt-1 ${input}`}>{CONTACT_STATUS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
      <label className="text-sm font-medium">Looked after by<select value={f.owner_id} onChange={set("owner_id")} className={`mt-1 ${input}`}><option value="">Me</option>{team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="sm:col-span-3 text-sm font-medium">Tags (comma separated)<input maxLength={300} value={f.tags} onChange={set("tags")} placeholder="e.g. techno, london, pays on time" className={`mt-1 ${input}`} /></label>
      <label className="sm:col-span-3 text-sm font-medium">Notes<textarea rows={3} maxLength={4000} value={f.notes} onChange={set("notes")} className={`mt-1 ${input}`} /></label>
      <div className="sm:col-span-3 flex items-center gap-3">
        <button type="submit" disabled={busy} className="px-5 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60">{busy ? "Saving…" : initial?.id ? "Save changes" : "Add contact"}</button>
        {!initial?.id && <button type="button" onClick={() => setOpen(false)} className="text-sm font-semibold text-gray-600">Cancel</button>}
        {msg && <span role="status" className={`text-sm ${msg === "Saved." ? "text-emerald-700" : "text-red-600"}`}>{msg}</span>}
      </div>
    </form>
  );
}

export function DeleteContact({ orgId, slug, id }: { orgId: string; slug: string; id: string }) {
  const router = useRouter();
  return <button type="button" onClick={async () => { if (!confirm("Delete this contact for the whole team? Their tasks stay.")) return; const r = await call(`/api/orgs/${orgId}/contacts/${id}`, "DELETE"); if (r.ok) router.push(`/workspace/${slug}/contacts`); else alert(r.error); }} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-red-600"><Trash2 className="w-4 h-4" aria-hidden="true" />Delete contact</button>;
}

export function LogForm({ orgId, contactId }: { orgId: string; contactId: string }) {
  const router = useRouter();
  const [kind, setKind] = useState("call");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setMsg(""); const r = await call(`/api/orgs/${orgId}/contacts/${contactId}/log`, "POST", { kind, body }); if (!r.ok) return setMsg(r.error); setBody(""); router.refresh(); }} className="flex flex-wrap gap-2 items-end">
      <label className="text-xs font-medium">Type<select value={kind} onChange={(e) => setKind(e.target.value)} className={`mt-1 ${input} !w-auto`}>{LOG_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
      <label className="flex-1 min-w-[220px] text-xs font-medium">What happened?<input required maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="e.g. Called Sam: holding 14 March, needs rider by Friday" className={`mt-1 ${input}`} /></label>
      <button type="submit" className="px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 text-white">Add</button>
      {msg && <p role="alert" className="w-full text-sm text-red-600">{msg}</p>}
    </form>
  );
}

export function TaskForm({ orgId, team, contacts, contactId }: { orgId: string; team: Person[]; contacts: Person[]; contactId?: string }) {
  const router = useRouter();
  const [f, setF] = useState({ title: "", due_date: "", assignee_id: "", priority: "normal", contact_id: contactId ?? "" });
  const [msg, setMsg] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setMsg(""); const r = await call(`/api/orgs/${orgId}/tasks`, "POST", { ...f, assignee_id: f.assignee_id || null, contact_id: f.contact_id || null }); if (!r.ok) return setMsg(r.error); setF({ ...f, title: "", due_date: "" }); router.refresh(); }} className="grid sm:grid-cols-6 gap-2 items-end">
      <label className="sm:col-span-2 text-xs font-medium">New task<input required maxLength={200} value={f.title} onChange={set("title")} placeholder="e.g. Send tech rider to Fabric" className={`mt-1 ${input}`} /></label>
      <label className="text-xs font-medium">Due<input type="date" value={f.due_date} onChange={set("due_date")} className={`mt-1 ${input}`} /></label>
      <label className="text-xs font-medium">Assigned to<select value={f.assignee_id} onChange={set("assignee_id")} className={`mt-1 ${input}`}><option value="">Anyone</option>{team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      {!contactId && <label className="text-xs font-medium">Contact<select value={f.contact_id} onChange={set("contact_id")} className={`mt-1 ${input}`}><option value="">None</option>{contacts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      <button type="submit" className="inline-flex justify-center items-center gap-1 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 text-white"><Plus className="w-4 h-4" aria-hidden="true" />Add task</button>
      {msg && <p role="alert" className="sm:col-span-6 text-sm text-red-600">{msg}</p>}
    </form>
  );
}

export type TaskView = { id: string; title: string; status: string; priority: string; due: { text: string; late?: boolean; soon?: boolean } | string | null; assignee: string | null; contact: { id: string; name: string } | null; canDelete: boolean };
export function TaskRow({ orgId, slug, t, editable }: { orgId: string; slug: string; t: TaskView; editable: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const move = async (status: string) => { setBusy(true); await call(`/api/orgs/${orgId}/tasks/${t.id}`, "PATCH", { status }); setBusy(false); router.refresh(); };
  const due = typeof t.due === "string" ? { text: t.due } : t.due;
  return (
    <li className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
      <div className="flex items-start gap-2">
        {editable && <button type="button" disabled={busy} onClick={() => move(t.status === "done" ? "todo" : "done")} aria-label={t.status === "done" ? `Mark “${t.title}” as not done` : `Mark “${t.title}” as done`} className={`mt-0.5 w-5 h-5 shrink-0 rounded-full border-2 grid place-items-center ${t.status === "done" ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300 hover:border-emerald-600"}`}>{t.status === "done" && <Check className="w-3 h-3" aria-hidden="true" />}</button>}
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-semibold ${t.status === "done" ? "line-through text-gray-500" : "text-gray-900 dark:text-white"}`}>{t.priority === "high" && t.status !== "done" && <span className="mr-1 text-[10px] font-bold text-red-700 bg-red-50 px-1.5 py-0.5 rounded">HIGH</span>}{t.title}</p>
          <p className="text-xs text-gray-500 flex flex-wrap gap-x-2">
            {due && <span className={"late" in due && due.late ? "font-bold text-red-700" : "soon" in due && due.soon ? "font-semibold text-amber-700" : ""}>{due.text}</span>}
            {t.assignee && <span>· {t.assignee}</span>}
            {t.contact && <Link href={`/workspace/${slug}/contacts/${t.contact.id}`} className="underline hover:text-emerald-700">· {t.contact.name}</Link>}
          </p>
        </div>
        {editable && t.status !== "done" && <button type="button" disabled={busy} onClick={() => move(t.status === "todo" ? "doing" : "todo")} className="text-[11px] font-bold text-gray-600 hover:text-emerald-700 whitespace-nowrap">{t.status === "todo" ? "Start →" : "← To do"}</button>}
        {t.canDelete && <button type="button" aria-label={`Delete “${t.title}”`} onClick={async () => { if (!confirm("Delete this task?")) return; await call(`/api/orgs/${orgId}/tasks/${t.id}`, "DELETE"); router.refresh(); }} className="text-gray-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
      </div>
    </li>
  );
}

export const STATUS_COLUMNS = TASK_STATUS;
export const PRIORITY_LIST = PRIORITIES;
