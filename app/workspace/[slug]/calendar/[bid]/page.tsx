import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { BOOKING_KINDS, BOOKING_STATUS, UUID, utcToLondonInput } from "@/lib/orgs/calendar";
import { CONTRACT_STATUS } from "@/lib/orgs/contracts";
import { currentUser, orgFor } from "@/lib/orgs/server";
import { BookingForm, DeleteBooking } from "@/components/business/CalendarClient";
import OrgShell from "../../OrgShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking | GRID Business" };

export default async function BookingPage({ params }: { params: Promise<{ slug: string; bid: string }> }) {
  const { slug, bid } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/workspace/${slug}/calendar/${bid}`);
  const m = await orgFor(slug, user.id);
  if (!m || !UUID.test(bid)) notFound();
  const admin = createAdminClient();
  const { data: b } = await admin.from("org_bookings").select("*").eq("id", bid).eq("org_id", m.org.id).maybeSingle();
  if (!b) notFound();
  const [{ data: contacts }, { data: contracts }] = await Promise.all([
    admin.from("org_contacts").select("id, name").eq("org_id", m.org.id).order("name").limit(1000),
    admin.from("org_contracts").select("id, title, status").eq("org_id", m.org.id).eq("booking_id", bid).limit(50),
  ]);
  const contact = (contacts ?? []).find((c) => c.id === b.contact_id);
  const editable = can(m.role, "edit");
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <OrgShell org={m.org} role={m.role} tab="calendar">
      <Link href={`/workspace/${slug}/calendar?m=${utcToLondonInput(b.starts_at).slice(0, 7)}`} className="text-sm text-gray-500 hover:underline">&larr; Calendar</Link>
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 space-y-1">
        <p className="text-xs font-bold uppercase text-gray-500">{BOOKING_KINDS.find((k) => k.id === b.kind)?.label} · {BOOKING_STATUS.find((k) => k.id === b.status)?.label}</p>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{b.title}</h2>
        <p className="text-sm text-gray-700 dark:text-gray-300">{when(b.starts_at)} to {when(b.ends_at)} (UK time)</p>
        <p className="text-sm text-gray-600 dark:text-gray-400">{[b.resource, b.location, b.fee_pence != null ? `£${(b.fee_pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2 })}` : null].filter(Boolean).join(" · ")}</p>
        {contact && <p className="text-sm">Contact: <Link href={`/workspace/${slug}/contacts/${contact.id}`} className="font-semibold text-emerald-700 hover:underline">{contact.name}</Link></p>}
      </div>
      <section aria-labelledby="ks" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
        <div className="flex items-center justify-between gap-2"><h2 id="ks" className="font-bold text-gray-900 dark:text-white">Contracts</h2>{editable && <Link href={`/workspace/${slug}/contracts?booking=${bid}`} className="text-sm font-semibold text-emerald-700 hover:underline">+ Start a contract for this booking</Link>}</div>
        {(contracts ?? []).length === 0 ? <p className="text-sm text-gray-500 mt-1">No contract yet.</p> : <ul className="mt-2 space-y-1">{(contracts ?? []).map((k) => <li key={k.id}><Link href={`/workspace/${slug}/contracts/${k.id}`} className="text-sm font-semibold hover:underline">{k.title}</Link> <span className="text-xs text-gray-500">({CONTRACT_STATUS.find((s) => s.id === k.status)?.label})</span></li>)}</ul>}
      </section>
      {editable && (
        <>
          <h2 className="font-bold text-gray-900 dark:text-white">Edit booking</h2>
          <BookingForm orgId={m.org.id} slug={slug} contacts={(contacts ?? []) as { id: string; name: string }[]} initial={{ id: b.id, title: b.title, kind: b.kind, status: b.status, starts: utcToLondonInput(b.starts_at), ends: utcToLondonInput(b.ends_at), resource: b.resource, location: b.location, contact_id: b.contact_id, fee: b.fee_pence != null ? (b.fee_pence / 100).toFixed(2) : "", notes: b.notes }} />
          <DeleteBooking orgId={m.org.id} slug={slug} id={b.id} />
        </>
      )}
      {!editable && b.notes && <p className="text-sm whitespace-pre-wrap">{b.notes}</p>}
    </OrgShell>
  );
}
