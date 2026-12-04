import Link from "next/link";
import { redirect } from "next/navigation";
import { BarChart3, CalendarDays, CalendarPlus, Megaphone, PoundSterling, QrCode, ScanLine, ShoppingCart, Ticket, Users, type LucideIcon } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Event } from "@/lib/types";

export const dynamic = "force-dynamic";

const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800";
const btnPrimary = "inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors";
const btnGhost = "inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors";

const SHORTCUTS: [string, string, LucideIcon, string][] = [
  ["Check-in", "/organizer/check-in", ScanLine, "Scan tickets at the door"],
  ["Analytics", "/organizer/analytics", BarChart3, "Sales over time"],
  ["Campaigns", "/organizer/campaigns", Megaphone, "Emails and promo codes"],
  ["Venue", "/organizer/venues/new", Users, "Add or edit a venue"],
];

/** The event's date has gone by. */
const isPast = (iso: string) => new Date(iso).getTime() < Date.now();

export default async function OrganizerDashboard() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: events } = await supabase
    .from("events")
    .select("*")
    .eq("organizer_id", user.id)
    .order("start_date", { ascending: false });

  const eventList = (events as Event[]) || [];
  const eventIds = eventList.map((e) => e.id);

  let totalRevenue = 0;
  let totalTicketsSold = 0;
  let orderCount = 0;
  const soldByEvent = new Map<string, number>();

  if (eventIds.length > 0) {
    const { data: orders } = await supabase
      .from("orders")
      .select("*")
      .in("event_id", eventIds)
      .eq("status", "paid");

    if (orders) {
      orderCount = orders.length;
      totalRevenue = orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
      for (const o of orders) {
        const tickets = o.tickets || [];
        for (const t of tickets) {
          totalTicketsSold += t.qty || 0;
          soldByEvent.set(o.event_id, (soldByEvent.get(o.event_id) ?? 0) + (t.qty || 0));
        }
      }
    }
  }

  const stats: [string, string, LucideIcon][] = [
    ["Events", String(eventList.length), CalendarDays],
    ["Tickets sold", totalTicketsSold.toLocaleString("en-GB"), Ticket],
    ["Orders", orderCount.toLocaleString("en-GB"), ShoppingCart],
    ["Revenue", `£${totalRevenue.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, PoundSterling],
  ];
  const badge = (e: Event) => {
    if (e.status === "cancelled") return { label: "Cancelled", cls: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" };
    if (e.status === "draft") return { label: "Draft", cls: "bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-gray-300" };
    if (isPast(e.end_date ?? e.start_date)) return { label: "Ended", cls: "bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-gray-300" };
    return { label: "On sale", cls: "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" };
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">Organizer</p>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Your events</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">Sell tickets, track sales and promote your nights.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/organizer/promote" className={btnGhost}><Megaphone className="w-4 h-4" aria-hidden="true" />Promote</Link>
          <Link href="/organizer/events/new" className={btnPrimary}><CalendarPlus className="w-4 h-4" aria-hidden="true" />Create event</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {stats.map(([label, value, Icon]) => (
          <div key={label} className={`${card} p-4`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
              <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Icon className="w-4 h-4" /></span>
            </div>
            <p className="text-2xl font-extrabold text-gray-900 dark:text-white mt-1 break-words">{value}</p>
          </div>
        ))}
      </div>

      <nav aria-label="Organizer tools" className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {SHORTCUTS.map(([title, href, Icon, blurb]) => (
          <Link key={href} href={href} className={`${card} p-3 flex items-center gap-3 hover:border-emerald-400 transition-colors`}>
            <span className="w-9 h-9 rounded-lg bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-200 grid place-items-center flex-none" aria-hidden="true"><Icon className="w-4 h-4" /></span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-gray-900 dark:text-white">{title}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">{blurb}</span>
            </span>
          </Link>
        ))}
      </nav>

      <section className={card} aria-labelledby="events-heading">
        <div className="px-5 pt-4 pb-3 border-b border-gray-100 dark:border-zinc-800 flex items-center justify-between">
          <h2 id="events-heading" className="font-bold text-gray-900 dark:text-white">Your events</h2>
          {eventList.length > 0 && <span className="text-xs text-gray-500">{eventList.length} event{eventList.length === 1 ? "" : "s"}</span>}
        </div>
        {eventList.length === 0 ? (
          <div className="p-10 text-center">
            <span className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><CalendarPlus className="w-7 h-7" /></span>
            <p className="font-bold text-gray-900 dark:text-white mt-3">You haven&apos;t created any events yet</p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-md mx-auto">Create an event, set your ticket prices and share the link. GRID handles payments, QR tickets and check-in.</p>
            <Link href="/organizer/events/new" className={`${btnPrimary} mt-5`}><CalendarPlus className="w-4 h-4" aria-hidden="true" />Create your first event</Link>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-zinc-800">
            {eventList.map((event) => {
              const b = badge(event);
              const sold = soldByEvent.get(event.id) ?? 0;
              return (
                <li key={event.id} className="p-4 flex flex-wrap items-center gap-3">
                  {event.hero_image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={event.hero_image} alt="" className="w-12 h-12 rounded-xl object-cover flex-none bg-gray-100" />
                  ) : (
                    <span className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-white grid place-items-center flex-none" aria-hidden="true"><QrCode className="w-5 h-5" /></span>
                  )}
                  <div className="flex-1 min-w-[180px]">
                    <p className="font-bold text-gray-900 dark:text-white">{event.title}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {new Date(event.start_date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <span className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full ${b.cls}`}>{b.label}</span>
                  <span className="text-sm font-semibold text-gray-700 dark:text-gray-300 sm:w-24 sm:text-right">{event.status === "published" ? `${sold.toLocaleString("en-GB")} sold` : "Not on sale"}</span>
                  <div className="flex gap-2">
                    <Link href={`/event/${event.id}`} className={`${btnGhost} px-4 py-2`}>View</Link>
                    <Link href={`/organizer/events/${event.id}`} className={`${btnPrimary} px-4 py-2`}>Manage</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
