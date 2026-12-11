"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { SPEND_KINDS, gbp, spendKindLabel } from "@/lib/orgs/spend";

const input = "w-full bg-gray-50 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500";
const green = "inline-flex items-center gap-1 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg";
const ghost = "inline-flex items-center gap-1 text-xs font-bold border border-gray-300 dark:border-zinc-700 hover:bg-gray-50 dark:hover:bg-zinc-800 disabled:opacity-50 px-3 py-1.5 rounded-lg";

async function call(url: string, method: string, body: unknown) {
  const r = await fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  return r?.ok ? { ok: true as const, ...d } : { ok: false as const, error: (d.error as string) || "Couldn't reach the server. Try again." };
}

/** "Ask to spend": within your limit it's approved straight away; otherwise an admin decides. */
export function AskToSpend({ orgId, limitText }: { orgId: string; limitText: string }) {
  const router = useRouter();
  const [f, setF] = useState({ kind: "booking", title: "", amount: "", needed_by: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form className="grid sm:grid-cols-6 gap-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setMsg(null);
      const r = await call(`/api/orgs/${orgId}/spend`, "POST", f);
      setBusy(false);
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      setMsg({ ok: true, text: r.status === "approved" ? "Approved straight away: it's within your limit. It's in the log." : "Sent to your admins. You'll get a notification when they decide." });
      setF({ kind: f.kind, title: "", amount: "", needed_by: "", note: "" });
      router.refresh();
    }}>
      <label className="sm:col-span-2 text-xs font-bold text-gray-500 uppercase">What for
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={`mt-1 ${input} normal-case font-normal`}>{SPEND_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
      <label className="sm:col-span-4 text-xs font-bold text-gray-500 uppercase">Details
        <input required minLength={2} maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. DJ for Sat 14 March" className={`mt-1 ${input} normal-case font-normal`} /></label>
      <label className="sm:col-span-2 text-xs font-bold text-gray-500 uppercase">Amount (£)
        <input required inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="420" className={`mt-1 ${input} normal-case font-normal`} /></label>
      <label className="sm:col-span-2 text-xs font-bold text-gray-500 uppercase">Needed by
        <input type="date" value={f.needed_by} onChange={(e) => setF({ ...f, needed_by: e.target.value })} className={`mt-1 ${input} normal-case font-normal`} /></label>
      <label className="sm:col-span-6 text-xs font-bold text-gray-500 uppercase">Note for the admin (optional)
        <textarea rows={2} maxLength={1000} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={`mt-1 ${input} normal-case font-normal`} /></label>
      <div className="sm:col-span-6 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white">{busy ? "Sending…" : "Ask to spend"}</button>
        <span className="text-xs text-gray-500">{limitText}</span>
        {msg && <span role="status" className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

export type ReqView = {
  id: string; kind: string; title: string; amount_pence: number; needed_by: string | null; note: string | null; status: string; auto_approved: boolean;
  created_at: string; decided_at: string | null; decision_note: string | null; requester_id: string | null; requester: string; decider: string;
};

const BADGE: Record<string, string> = { waiting: "bg-amber-100 text-amber-800", approved: "bg-emerald-100 text-emerald-800", declined: "bg-red-100 text-red-800", cancelled: "bg-gray-100 text-gray-700" };
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Why a request came to an admin, in plain words. */
function why(r: ReqView, limit: number | null | undefined): string {
  if (r.kind === "ad") return "Ads need an admin's OK";
  if (limit === 0) return "Always asks";
  if (typeof limit === "number" && r.amount_pence > limit) return `Over their ${gbp(limit)} limit`;
  return "Would go over the monthly budget";
}

/** Spend requests: admins approve or decline (not their own); the person who asked can withdraw. */
export function RequestList({ orgId, me, isAdmin, requests, empty, limitFor }: { orgId: string; me: string; isAdmin: boolean; requests: ReqView[]; empty: string; limitFor?: Record<string, number | null> }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState<Record<string, string>>({});
  if (!requests.length) return <p className="p-4 text-sm text-gray-500">{empty}</p>;
  async function act(id: string, action: "approve" | "decline" | "cancel") {
    setBusy(id + action); setErr((e) => ({ ...e, [id]: "" }));
    const r = await call(`/api/orgs/${orgId}/spend/${id}`, "PATCH", { action, note: notes[id] ?? "" });
    setBusy(null);
    if (!r.ok) return setErr((e) => ({ ...e, [id]: r.error }));
    router.refresh();
  }
  return (
    <ul className="divide-y divide-gray-100 dark:divide-zinc-800">
      {requests.map((r) => {
        const mine = r.requester_id === me;
        const decide = isAdmin && !mine && r.status === "waiting";
        return (
          <li key={r.id} className="p-4 flex flex-col md:flex-row md:items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-900 dark:text-white"><b>{mine ? "You" : r.requester}</b> {r.status === "waiting" ? "asked to spend" : "spent"} <b>{gbp(r.amount_pence)}</b> · {spendKindLabel(r.kind)}</p>
              <p className="text-sm text-gray-700 dark:text-gray-300 truncate">{r.title}{r.needed_by ? ` · needed by ${day(r.needed_by)}` : ""}</p>
              {r.note && <p className="text-xs text-gray-500 mt-0.5">“{r.note}”</p>}
              <p className="text-xs mt-1 flex flex-wrap items-center gap-2">
                <span className={`px-1.5 py-0.5 rounded font-bold ${BADGE[r.status] ?? BADGE.cancelled}`}>{r.auto_approved ? "Approved · within limit" : r.status[0].toUpperCase() + r.status.slice(1)}</span>
                <span className="text-gray-500">{day(r.created_at)}{r.decided_at && !r.auto_approved && r.status !== "cancelled" ? ` · by ${r.decider} on ${day(r.decided_at)}` : ""}</span>
                {decide && <span className="text-amber-700">{why(r, limitFor?.[r.requester_id ?? ""])}</span>}
              </p>
              {r.decision_note && <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">Admin note: “{r.decision_note}”</p>}
              {err[r.id] && <p role="alert" className="text-xs text-red-600 mt-1">{err[r.id]}</p>}
            </div>
            {decide && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input aria-label={`Note for ${r.requester}`} placeholder="Note (optional)" maxLength={500} value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} className={`${input} w-40 py-1.5 text-xs`} />
                <button disabled={!!busy} onClick={() => act(r.id, "approve")} className={green}><Check className="w-3.5 h-3.5" aria-hidden="true" />Approve</button>
                <button disabled={!!busy} onClick={() => act(r.id, "decline")} className={ghost}><X className="w-3.5 h-3.5" aria-hidden="true" />Decline</button>
              </div>
            )}
            {mine && r.status === "waiting" && <button disabled={!!busy} onClick={() => act(r.id, "cancel")} className={ghost}>Withdraw</button>}
          </li>
        );
      })}
    </ul>
  );
}

const pounds = (p: number | null) => (p === null ? "" : String(p / 100));

/** Team-wide rules: monthly budget, default limit for members, ads need approval. */
export function RulesForm({ orgId, budget, defaultLimit, adsNeedApproval }: { orgId: string; budget: number | null; defaultLimit: number; adsNeedApproval: boolean }) {
  const router = useRouter();
  const [f, setF] = useState({ monthly_budget: pounds(budget), default_limit: pounds(defaultLimit), ads_need_approval: adsNeedApproval });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setMsg(null);
      const r = await call(`/api/orgs/${orgId}/rules`, "PATCH", { ...f, default_limit: f.default_limit === "" ? "0" : f.default_limit });
      setBusy(false); setMsg(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    }}>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="text-sm font-semibold">Monthly budget (£)
          <input inputMode="decimal" value={f.monthly_budget} onChange={(e) => setF({ ...f, monthly_budget: e.target.value })} placeholder="No budget" className={`mt-1 ${input} font-normal`} />
          <span className="block text-xs text-gray-500 font-normal mt-1">Anything that would go over it always comes to an admin. Leave empty for no budget.</span></label>
        <label className="text-sm font-semibold">Members can spend without asking (£)
          <input inputMode="decimal" value={f.default_limit} onChange={(e) => setF({ ...f, default_limit: e.target.value })} placeholder="0" className={`mt-1 ${input} font-normal`} />
          <span className="block text-xs text-gray-500 font-normal mt-1">Per item. 0 means members always ask. You can change it for each person in Team &amp; roles.</span></label>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={f.ads_need_approval} onChange={(e) => setF({ ...f, ads_need_approval: e.target.checked })} className="mt-0.5 accent-emerald-600" />
        <span><b>Ads and boosts always need an admin&apos;s OK</b><span className="block text-xs text-gray-500">Recommended: ads are public and spend money every day.</span></span></label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white">Save rules</button>
        {msg && <span role="status" className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

export type LimitRow = { user_id: string; name: string; role: string; isAdmin: boolean; limit: number | null; custom: boolean };

/** Per-person "can spend without asking" amounts. */
export function LimitsTable({ orgId, rows, defaultLimit }: { orgId: string; rows: LimitRow[]; defaultLimit: number }) {
  const router = useRouter();
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.user_id, r.custom ? (r.limit === null ? "" : String(r.limit / 100)) : String(defaultLimit / 100)])));
  const [msg, setMsg] = useState<Record<string, { ok: boolean; text: string }>>({});
  async function save(id: string) {
    const r = await call(`/api/orgs/${orgId}/rules`, "PATCH", { user_id: id, limit: vals[id] ?? "" });
    setMsg((m) => ({ ...m, [id]: r.ok ? { ok: true, text: "Saved" } : { ok: false, text: r.error } }));
    if (r.ok) router.refresh();
  }
  return (
    <table className="w-full text-sm">
      <thead><tr className="text-xs text-gray-500 text-left"><th className="p-3 font-semibold">Person</th><th className="font-semibold">Role</th><th className="font-semibold">Can spend without asking (£ per item)</th></tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.user_id} className="border-t border-gray-100 dark:border-zinc-800">
          <td className="p-3 font-semibold">{r.name}</td>
          <td className="text-xs">{r.role}</td>
          <td className="py-2 pr-3">{r.isAdmin ? <span className="text-xs text-gray-500">No limit (admins and owners decide)</span> : (
            <span className="flex flex-wrap items-center gap-2">
              <input aria-label={`Limit for ${r.name}`} inputMode="decimal" value={vals[r.user_id] ?? ""} onChange={(e) => setVals({ ...vals, [r.user_id]: e.target.value })} placeholder="No limit" className={`${input} w-28 py-1.5`} />
              <button onClick={() => save(r.user_id)} className={ghost}>Save</button>
              {msg[r.user_id] && <span className={`text-xs ${msg[r.user_id].ok ? "text-emerald-700" : "text-red-600"}`}>{msg[r.user_id].text}</span>}
            </span>
          )}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}
