import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Download, DoorOpen, Ticket, UserCheck, UserX } from "lucide-react";
import { loadAttendance } from "@/lib/events/attendance-server";
import { attendance } from "@/lib/events/attendance";

export const dynamic = "force-dynamic";
export const metadata = { title: "Attendance | GRID" };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

export default async function AttendancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await loadAttendance(id);
  if (!d) redirect(`/login?redirect=/organizer/events/${id}/attendance`);
  if (d === "forbidden") return notFound();
  const a = attendance(d.tickets, d.event.start_date);
  const peak = Math.max(1, ...a.arrivals.map((x) => x.count));
  const card = "rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5";
  const stats = [
    { label: "Tickets sold", value: a.sold, icon: Ticket },
    { label: "Checked in", value: a.checkedIn, icon: UserCheck, note: `${a.rate}% of tickets` },
    { label: a.ended ? "No-shows" : "Not in yet", value: a.notYet, icon: UserX },
    { label: "Doors", value: a.firstIn ? when(a.firstIn).split(", ").pop()! : "–", icon: DoorOpen, note: a.lastIn ? `last in ${when(a.lastIn).split(", ").pop()}` : "no check-ins yet" },
  ];
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <Link href={"/organizer/events/" + d.event.id} className="text-sm text-gray-500 hover:underline">← Back to event dashboard</Link>
      <h1 className="text-5xl font-bold uppercase mt-4 mb-2" style={{ fontFamily: "var(--font-antonio)" }}>Attendance</h1>
      <p className="text-gray-600 dark:text-gray-400 mb-6">{d.event.title}{d.event.start_date ? ` · ${when(d.event.start_date)}` : ""}{d.event.venue_name ? ` · ${d.event.venue_name}` : ""}</p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {stats.map((s) => (
          <div key={s.label} className={card}>
            <p className="text-xs font-semibold text-gray-500 flex items-center gap-1.5"><s.icon className="w-4 h-4 text-emerald-600" aria-hidden="true" />{s.label}</p>
            <p className="mt-1 text-3xl font-bold text-gray-900 dark:text-white tabular-nums">{s.value}</p>
            {s.note && <p className="text-xs text-gray-500 mt-0.5">{s.note}</p>}
          </div>
        ))}
      </div>

      <section className={`${card} mt-4`} aria-labelledby="arr-h">
        <h2 id="arr-h" className="font-bold text-gray-900 dark:text-white">When people arrived</h2>
        <p className="text-xs text-gray-500">Check-ins every 30 minutes (UK time). Use it to plan door staff and set times.</p>
        {a.arrivals.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">No one has been checked in yet. Scan tickets at the door with <Link href="/organizer/check-in" className="underline hover:text-emerald-700">Check-in</Link>.</p>
        ) : (
          <div className="mt-4 flex items-end gap-1 h-40" role="img" aria-label={`Arrivals: ${a.arrivals.map((x) => `${x.label} ${x.count}`).join(", ")}`}>
            {a.arrivals.map((x) => (
              <div key={x.label} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full group">
                <span className="text-[10px] font-semibold text-gray-700 dark:text-gray-300 tabular-nums opacity-0 group-hover:opacity-100">{x.count}</span>
                <div className="w-full rounded-t bg-emerald-600" style={{ height: `${Math.max(2, (x.count / peak) * 100)}%` }} title={`${x.label}: ${x.count}`} />
                <span className="mt-1 text-[10px] text-gray-500 tabular-nums">{x.label}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`${card} mt-4`} aria-labelledby="type-h">
        <div className="flex items-center justify-between gap-3">
          <h2 id="type-h" className="font-bold text-gray-900 dark:text-white">By ticket type</h2>
          <a href={`/api/organizer/events/${d.event.id}/attendance`} download className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium bg-black text-white hover:bg-gray-800"><Download className="w-4 h-4" aria-hidden="true" />Download CSV</a>
        </div>
        {a.byType.length === 0 ? <p className="mt-3 text-sm text-gray-500">No tickets sold yet.</p> : (
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-left text-gray-500 border-b border-gray-100 dark:border-gray-800"><th className="py-2 font-semibold">Ticket</th><th className="py-2 font-semibold text-right">Sold</th><th className="py-2 font-semibold text-right">Checked in</th><th className="py-2 font-semibold text-right">Rate</th></tr></thead>
            <tbody>{a.byType.map((t) => (
              <tr key={t.type} className="border-b border-gray-50 dark:border-gray-800/50"><td className="py-2 text-gray-900 dark:text-white">{t.type}</td><td className="py-2 text-right tabular-nums">{t.sold}</td><td className="py-2 text-right tabular-nums">{t.checkedIn}</td><td className="py-2 text-right tabular-nums font-semibold">{t.rate}%</td></tr>
            ))}</tbody>
          </table>
        )}
        {a.cancelled > 0 && <p className="mt-2 text-xs text-gray-500">{a.cancelled} cancelled or refunded {a.cancelled === 1 ? "ticket is" : "tickets are"} not counted.</p>}
        <p className="mt-2 text-xs text-gray-500">The CSV has one row per ticket (type, price, status, check-in time). It doesn&apos;t include buyers&apos; names or emails.</p>
      </section>
    </div>
  );
}
