"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { BOOKING_KINDS, BOOKING_STATUS } from "@/lib/orgs/calendar";

type Person = { id: string; name: string };
type Clash = { id: string; title: string; starts_at: string; status: string };
const input = "w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export type BookingInit = { id?: string; title?: string; kind?: string; status?: string; starts?: string; ends?: string; resource?: string | null; location?: string | null; contact_id?: string | null; fee?: string; notes?: string | null };

/** Add or edit a booking. If it double-books someone, shows the clash and asks before saving. */
export function BookingForm({ orgId, slug, contacts, initial, day, open: startOpen = false }: { orgId: string; slug: string; contacts: Person[]; initial?: BookingInit; day?: string; open?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen || !!initial?.id);
  const d = day ?? "";
  const [f, setF] = useState({
    title: initial?.title ?? "", kind: initial?.kind ?? "gig", status: initial?.status ?? "pencil",
    starts: initial?.starts ?? (d ? `${d}T20:00` : ""), ends: initial?.ends ?? (d ? `${d}T23:00` : ""),
    resource: initial?.resource ?? "", location: initial?.location ?? "", contact_id: initial?.contact_id ?? "", fee: initial?.fee ?? "", notes: initial?.notes ?? "",
  });
  const [msg, setMsg] = useState("");
  const [clash, setClash] = useState<Clash[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white"><Plus className="w-4 h-4" aria-hidden="true" />Add booking</button>;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setClash(null); setF({ ...f, [k]: e.target.value }); };
  const save = async (force: boolean) => {
    setBusy(true); setMsg("");
    const r = await fetch(initial?.id ? `/api/orgs/${orgId}/bookings/${initial.id}` : `/api/orgs/${orgId}/bookings`, { method: initial?.id ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, contact_id: f.contact_id || null, force }) }).catch(() => null);
    const data = await r?.json().catch(() => ({}));
    setBusy(false);
    if (r?.status === 409 && data?.clashes) return setClash(data.clashes);
    if (!r?.ok) return setMsg(data?.error || "Something went wrong.");
    setClash(null);
    if (initial?.id) { setMsg("Saved."); router.refresh(); } else router.push(`/workspace/${slug}/calendar/${data.id}`);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(false); }} className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 grid sm:grid-cols-3 gap-3">
      <label className="sm:col-span-2 text-sm font-medium">Title *<input required maxLength={160} value={f.title} onChange={set("title")} placeholder="e.g. Maya Okafor at Fabric" className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Type<select value={f.kind} onChange={set("kind")} className={`mt-1 ${input}`}>{BOOKING_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
      <label className="text-sm font-medium">Starts (UK time) *<input required type="datetime-local" value={f.starts} onChange={set("starts")} className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Ends (UK time) *<input required type="datetime-local" value={f.ends} onChange={set("ends")} className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Status<select value={f.status} onChange={set("status")} className={`mt-1 ${input}`}>{BOOKING_STATUS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
      <label className="text-sm font-medium">Who or what is booked<input maxLength={120} value={f.resource} onChange={set("resource")} placeholder="Artist, room or person" className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Where<input maxLength={160} value={f.location} onChange={set("location")} placeholder="Venue, studio or city" className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Fee (£)<input inputMode="decimal" maxLength={12} value={f.fee} onChange={set("fee")} placeholder="e.g. 450" className={`mt-1 ${input}`} /></label>
      <label className="text-sm font-medium">Contact<select value={f.contact_id} onChange={set("contact_id")} className={`mt-1 ${input}`}><option value="">None</option>{contacts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="sm:col-span-2 text-sm font-medium">Notes<textarea rows={2} maxLength={4000} value={f.notes} onChange={set("notes")} className={`mt-1 ${input}`} /></label>
      {clash && (
        <div role="alert" className="sm:col-span-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 p-3 text-sm text-amber-900 dark:text-amber-200">
          <p className="font-bold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" aria-hidden="true" />{f.resource} is already booked at this time:</p>
          <ul className="list-disc ml-6 my-1">{clash.map((c) => <li key={c.id}>{c.title}: {when(c.starts_at)} ({c.status === "confirmed" ? "confirmed" : "pencilled"})</li>)}</ul>
          <div className="flex gap-3 mt-2"><button type="button" disabled={busy} onClick={() => save(true)} className="px-4 py-1.5 rounded-lg font-bold bg-amber-600 text-white">Save anyway</button><button type="button" onClick={() => setClash(null)} className="font-semibold">Change it</button></div>
        </div>
      )}
      <div className="sm:col-span-3 flex items-center gap-3">
        <button type="submit" disabled={busy} className="px-5 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60">{busy ? "Saving…" : initial?.id ? "Save changes" : "Add booking"}</button>
        {!initial?.id && <button type="button" onClick={() => setOpen(false)} className="text-sm font-semibold text-gray-600">Cancel</button>}
        {msg && <span role="status" className={`text-sm ${msg === "Saved." ? "text-emerald-700" : "text-red-600"}`}>{msg}</span>}
      </div>
    </form>
  );
}

export function DeleteBooking({ orgId, slug, id }: { orgId: string; slug: string; id: string }) {
  const router = useRouter();
  return <button type="button" onClick={async () => { if (!confirm("Remove this booking from the calendar for the whole team?")) return; const r = await fetch(`/api/orgs/${orgId}/bookings/${id}`, { method: "DELETE" }).catch(() => null); if (r?.ok) router.push(`/workspace/${slug}/calendar`); else alert("Couldn't remove it."); }} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-red-600"><Trash2 className="w-4 h-4" aria-hidden="true" />Remove booking</button>;
}
