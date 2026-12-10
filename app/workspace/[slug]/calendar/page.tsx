import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { BOOKING_KINDS, londonToUtc, monthGrid, monthOf, shiftMonth, ukDay, ukTime } from "@/lib/orgs/calendar";
import { currentUser, orgFor } from "@/lib/orgs/server";
import { BookingForm } from "@/components/business/CalendarClient";
import OrgShell from "../OrgShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calendar | GRID Business" };

type B = { id: string; title: string; kind: string; status: string; starts_at: string; ends_at: string; resource: string | null; location: string | null };
const tone = (s: string) => (s === "confirmed" ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200" : s === "cancelled" ? "bg-gray-100 text-gray-500 line-through dark:bg-gray-800" : "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200");
const kindLabel = (k: string) => BOOKING_KINDS.find((x) => x.id === k)?.label ?? k;

export default async function CalendarPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ m?: string; day?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/workspace/${slug}/calendar`);
  const m = await orgFor(slug, user.id);
  if (!m) notFound();
  const month = monthOf(sp.m);
  const weeks = monthGrid(month);
  const from = londonToUtc(`${weeks[0][0].day}T00:00`)!.toISOString();
  const to = londonToUtc(`${weeks[weeks.length - 1][6].day}T23:59`)!.toISOString();
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const [{ data: rows, error }, { data: upcoming }, { data: contacts }] = await Promise.all([
    admin.from("org_bookings").select("id, title, kind, status, starts_at, ends_at, resource, location").eq("org_id", m.org.id).lt("starts_at", to).gt("ends_at", from).order("starts_at").limit(1000),
    admin.from("org_bookings").select("id, title, kind, status, starts_at, ends_at, resource, location").eq("org_id", m.org.id).neq("status", "cancelled").gte("ends_at", nowIso).order("starts_at").limit(8),
    admin.from("org_contacts").select("id, name").eq("org_id", m.org.id).order("name").limit(1000),
  ]);
  const editable = can(m.role, "edit");
  // A booking shows on every UK day it covers.
  const byDay = new Map<string, B[]>();
  for (const b of (rows ?? []) as B[]) {
    const last = ukDay(new Date(Date.parse(b.ends_at) - 1).toISOString());
    for (let d = ukDay(b.starts_at), n = 0; d <= last && n < 32; n++) {
      byDay.set(d, [...(byDay.get(d) ?? []), b]);
      d = new Date(Date.parse(d + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);
    }
  }
  const today = ukDay(nowIso);
  const label = new Date(month + "-01T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const day = sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : undefined;
  return (
    <OrgShell org={m.org} role={m.role} tab="calendar">
      {error ? <p className="text-sm text-gray-600">The calendar is being switched on. Please check back soon.</p> : (
        <>
          {editable && <BookingForm key={day ?? "new"} orgId={m.org.id} slug={slug} contacts={(contacts ?? []) as { id: string; name: string }[]} day={day} open={!!day} />}
          <div className="grid lg:grid-cols-[1fr_260px] gap-4">
            <section aria-labelledby="month" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
              <div className="flex items-center justify-between mb-2">
                <h2 id="month" className="text-lg font-bold text-gray-900 dark:text-white">{label}</h2>
                <div className="flex items-center gap-1">
                  <Link href={`/workspace/${slug}/calendar?m=${shiftMonth(month, -1)}`} aria-label="Previous month" className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><ChevronLeft className="w-5 h-5" /></Link>
                  <Link href={`/workspace/${slug}/calendar`} className="px-2 py-1 text-sm font-semibold rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">Today</Link>
                  <Link href={`/workspace/${slug}/calendar?m=${shiftMonth(month, 1)}`} aria-label="Next month" className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><ChevronRight className="w-5 h-5" /></Link>
                </div>
              </div>
              <div className="grid grid-cols-7 text-[11px] font-bold text-gray-500 uppercase mb-1">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="px-1">{d}</div>)}</div>
              <div className="grid grid-cols-7 gap-px bg-gray-200 dark:bg-gray-800 rounded-lg overflow-hidden">
                {weeks.flat().map((c) => {
                  const list = byDay.get(c.day) ?? [];
                  return (
                    <div key={c.day} className={`min-h-[84px] p-1 ${c.inMonth ? "bg-white dark:bg-gray-900" : "bg-gray-50 dark:bg-gray-950 text-gray-400"}`}>
                      <div className="flex justify-between items-center">
                        <span className={`text-xs font-semibold ${c.day === today ? "bg-emerald-600 text-white rounded-full w-5 h-5 grid place-items-center" : ""}`}>{Number(c.day.slice(8))}</span>
                        {editable && c.inMonth && <Link href={`/workspace/${slug}/calendar?m=${month}&day=${c.day}`} aria-label={`Add a booking on ${c.day}`} className="text-gray-300 hover:text-emerald-600 text-sm leading-none px-1">+</Link>}
                      </div>
                      <ul className="mt-0.5 space-y-0.5">
                        {list.slice(0, 3).map((b) => <li key={b.id}><Link href={`/workspace/${slug}/calendar/${b.id}`} title={`${b.title} · ${ukTime(b.starts_at)}`} className={`block truncate rounded px-1 text-[11px] font-medium ${tone(b.status)}`}>{ukDay(b.starts_at) === c.day && <span className="font-bold">{ukTime(b.starts_at)} </span>}{b.title}</Link></li>)}
                        {list.length > 3 && <li className="text-[10px] text-gray-500 px-1">+{list.length - 3} more</li>}
                      </ul>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 flex flex-wrap gap-3 text-xs text-gray-500"><span><span className="inline-block w-2.5 h-2.5 rounded bg-amber-200 mr-1" />Pencilled</span><span><span className="inline-block w-2.5 h-2.5 rounded bg-emerald-200 mr-1" />Confirmed</span><span><span className="inline-block w-2.5 h-2.5 rounded bg-gray-200 mr-1" />Cancelled</span><span>All times are UK time.</span></p>
            </section>
            <section aria-labelledby="next" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
              <h2 id="next" className="font-bold text-gray-900 dark:text-white mb-2">Coming up</h2>
              {(upcoming ?? []).length === 0 ? <p className="text-sm text-gray-500">Nothing booked yet.</p> : (
                <ul className="space-y-2">{((upcoming ?? []) as B[]).map((b) => (
                  <li key={b.id}><Link href={`/workspace/${slug}/calendar/${b.id}`} className="block rounded-lg p-2 hover:bg-gray-50 dark:hover:bg-gray-800">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">{b.title}</p>
                    <p className="text-xs text-gray-500">{new Date(b.starts_at).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {kindLabel(b.kind)}{b.status === "pencil" ? " · pencilled" : ""}</p>
                    {(b.resource || b.location) && <p className="text-xs text-gray-500">{[b.resource, b.location].filter(Boolean).join(" · ")}</p>}
                  </Link></li>
                ))}</ul>
              )}
            </section>
          </div>
          <p className="text-xs text-gray-500">If a new booking double-books the same artist, room or person, GRID warns you before saving.</p>
        </>
      )}
    </OrgShell>
  );
}
