"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Crown, LogOut, Trash2, UserPlus, X } from "lucide-react";
import { ORG_KINDS, ROLES, roleLabel, type Role } from "@/lib/orgs/core";

const input = "w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";
const call = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
  const d = await r?.json().catch(() => ({}));
  return r?.ok ? { ok: true as const, d } : { ok: false as const, error: (d?.error as string) || "Something went wrong.", upgrade: d?.upgrade as string | undefined };
};

export function CreateOrgForm() {
  const router = useRouter();
  const [f, setF] = useState({ name: "", kind: "label", city: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(""); const r = await call("/api/orgs", "POST", f); setBusy(false); if (!r.ok) return setError(r.error); router.push(`/workspace/${r.d.slug}`); }} className="grid sm:grid-cols-4 gap-2 items-end">
      <label className="sm:col-span-2 text-sm font-medium">Name<input required minLength={2} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Peckham Sound Records" className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Type<select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={`mt-1 ${input}`}>{ORG_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
      <label className="text-sm font-medium">City<input maxLength={80} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} className={`mt-1 ${input}`} /></label>
      <div className="sm:col-span-4 flex items-center gap-3">
        <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60">{busy ? "Creating…" : "Create organisation"}</button>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>
    </form>
  );
}

export function InviteAnswer({ orgId }: { orgId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const answer = async (action: "accept" | "decline") => { setBusy(true); const r = await call(`/api/orgs/${orgId}/invite`, "POST", { action }); setBusy(false); if (r.ok && action === "accept" && r.d.slug) router.push(`/workspace/${r.d.slug}`); else router.refresh(); };
  return (
    <div className="flex gap-2">
      <button type="button" disabled={busy} onClick={() => answer("accept")} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-bold bg-emerald-600 text-white"><Check className="w-4 h-4" aria-hidden="true" />Accept</button>
      <button type="button" disabled={busy} onClick={() => answer("decline")} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-bold border border-gray-300 dark:border-gray-700"><X className="w-4 h-4" aria-hidden="true" />Decline</button>
    </div>
  );
}

type Member = { user_id: string; name: string; username: string | null; role: Role; status: string };
export function TeamManager({ orgId, me, myRole, members, seats }: { orgId: string; me: string; myRole: Role; members: Member[]; seats: number }) {
  const router = useRouter();
  const [inv, setInv] = useState({ username: "", role: "member" });
  const [msg, setMsg] = useState<{ text: string; bad?: boolean; upgrade?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const manage = myRole === "owner" || myRole === "admin";
  const done = (r: Awaited<ReturnType<typeof call>>, ok: string) => { setBusy(false); if (!r.ok) return setMsg({ text: r.error, bad: true, upgrade: r.upgrade }); setMsg({ text: ok }); router.refresh(); };
  const assignable = ROLES.filter((r) => myRole === "owner" || r.id !== "owner");
  return (
    <div className="space-y-4">
      {manage && (
        <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setMsg(null); const r = await call(`/api/orgs/${orgId}/members`, "POST", inv); done(r, `Invitation sent to @${inv.username.replace(/^@/, "")}.`); if (r.ok) setInv({ username: "", role: "member" }); }} className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 grid sm:grid-cols-4 gap-2 items-end">
          <label className="sm:col-span-2 text-sm font-medium">Invite a GRID member<input required value={inv.username} onChange={(e) => setInv({ ...inv, username: e.target.value })} placeholder="@username" className={`mt-1 ${input}`} /></label>
          <label className="text-sm font-medium">Role<select value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })} className={`mt-1 ${input}`}>{assignable.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
          <button type="submit" disabled={busy} className="inline-flex justify-center items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60"><UserPlus className="w-4 h-4" aria-hidden="true" />Invite</button>
          <p className="sm:col-span-4 text-xs text-gray-500">{members.length} of {seats} seats used. They&apos;ll get a notification and can accept or decline.</p>
        </form>
      )}
      {msg && <p role={msg.bad ? "alert" : "status"} className={`text-sm ${msg.bad ? "text-red-600" : "text-emerald-700"}`}>{msg.text} {msg.upgrade && <a href={msg.upgrade} className="underline">See plans</a>}</p>}
      <ul className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 divide-y divide-gray-100 dark:divide-gray-800">
        {members.map((p) => {
          const self = p.user_id === me;
          const canEdit = manage && !self && !(myRole === "admin" && p.role === "owner");
          return (
            <li key={p.user_id} className="flex flex-wrap items-center gap-3 p-4">
              <span className="w-10 h-10 rounded-full bg-emerald-800 text-white grid place-items-center font-bold" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-gray-900 dark:text-white">{p.username ? <a href={`/u/${p.username}`} className="hover:underline">{p.name}</a> : p.name}{self && <span className="text-xs font-normal text-gray-500"> (you)</span>}</p>
                <p className="text-xs text-gray-500">{p.status === "invited" ? "Invited: waiting for them to accept" : `@${p.username ?? ""}`}</p>
              </div>
              {canEdit ? (
                <label className="text-xs"><span className="sr-only">Role for {p.name}</span>
                  <select value={p.role} disabled={busy} onChange={async (e) => { setBusy(true); setMsg(null); done(await call(`/api/orgs/${orgId}/members/${p.user_id}`, "PATCH", { role: e.target.value }), `${p.name} is now ${roleLabel(e.target.value)}.`); }} className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-2 py-1.5 text-sm">{assignable.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
                </label>
              ) : <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${p.role === "owner" ? "bg-amber-50 text-amber-900" : "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300"}`}>{p.role === "owner" && <Crown className="inline w-3 h-3 mr-1 -mt-0.5" aria-hidden="true" />}{roleLabel(p.role)}</span>}
              {myRole === "owner" && !self && p.status === "active" && p.role !== "owner" && (
                <button type="button" disabled={busy} onClick={async () => { if (!confirm(`Make ${p.name} the owner? You'll become an admin.`)) return; setBusy(true); done(await call(`/api/orgs/${orgId}/transfer`, "POST", { userId: p.user_id }), `${p.name} is now the owner.`); }} className="text-xs font-semibold text-gray-600 hover:text-amber-700">Make owner</button>
              )}
              {canEdit && <button type="button" disabled={busy} aria-label={`Remove ${p.name}`} onClick={async () => { if (!confirm(`Remove ${p.name} from the team?`)) return; setBusy(true); done(await call(`/api/orgs/${orgId}/members/${p.user_id}`, "DELETE"), `${p.name} was removed.`); }} className="p-2 rounded-lg text-gray-500 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
              {self && <button type="button" disabled={busy} onClick={async () => { if (!confirm("Leave this organisation?")) return; setBusy(true); const r = await call(`/api/orgs/${orgId}/members/${me}`, "DELETE"); if (r.ok) return router.push("/workspace"); done(r, ""); }} className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 hover:text-red-600"><LogOut className="w-3.5 h-3.5" aria-hidden="true" />Leave</button>}
            </li>
          );
        })}
      </ul>
      <dl className="grid sm:grid-cols-2 gap-2 text-xs text-gray-600 dark:text-gray-400">{ROLES.map((r) => <div key={r.id} className="rounded-lg bg-gray-50 dark:bg-gray-950 p-2"><dt className="font-bold text-gray-800 dark:text-gray-200">{r.label}</dt><dd>{r.can}</dd></div>)}</dl>
    </div>
  );
}

export function OrgSettings({ org, canDelete }: { org: { id: string; name: string; slug: string; kind: string; city: string | null }; canDelete: boolean }) {
  const router = useRouter();
  const [f, setF] = useState({ name: org.name, kind: org.kind, city: org.city ?? "" });
  const [confirmText, setConfirmText] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <div className="space-y-4">
      <form onSubmit={async (e) => { e.preventDefault(); const r = await call(`/api/orgs/${org.id}`, "PATCH", f); setMsg(r.ok ? "Saved." : r.error); if (r.ok) router.refresh(); }} className="grid sm:grid-cols-4 gap-2 items-end">
        <label className="sm:col-span-2 text-sm font-medium">Name<input required minLength={2} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={`mt-1 ${input}`} /></label>
        <label className="text-sm font-medium">Type<select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={`mt-1 ${input}`}>{ORG_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
        <label className="text-sm font-medium">City<input maxLength={80} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} className={`mt-1 ${input}`} /></label>
        <div className="sm:col-span-4 flex items-center gap-3"><button type="submit" className="px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 text-white">Save</button>{msg && <span role="status" className="text-sm text-gray-600">{msg}</span>}</div>
      </form>
      {canDelete && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 p-3">
          <p className="text-sm font-bold text-red-700">Delete this organisation</p>
          <p className="text-xs text-gray-600 dark:text-gray-400">This removes the team, its contacts, tasks, bookings and contracts for everyone. Type <b>{org.slug}</b> to confirm.</p>
          <div className="mt-2 flex gap-2"><input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} aria-label="Type the organisation's address to confirm" className={input} />
            <button type="button" disabled={confirmText !== org.slug} onClick={async () => { const r = await call(`/api/orgs/${org.id}`, "DELETE", { confirm: confirmText }); if (r.ok) router.push("/workspace"); else setMsg(r.error); }} className="px-4 py-2 rounded-lg text-sm font-bold bg-red-600 text-white disabled:opacity-40">Delete</button></div>
        </div>
      )}
    </div>
  );
}
