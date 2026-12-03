import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, MapPin, Ticket } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";

export const dynamic = "force-dynamic";
export const metadata = { title: "My tickets | GRID", description: "Your GRID tickets." };

type Row = {
  id: string;
  status: string | null;
  tier_name: string | null;
  price_pence: number | null;
  checked_in_at: string | null;
  created_at: string;
  events: { id: string; title: string; start_date: string; venue_name: string | null; venue_city: string | null; hero_image: string | null } | null;
};

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
/** Current time, read outside render helpers for the "upcoming" cut-off. */
function nowMs() {
  return Date.now();
}
const STATUS: Record<string, string> = { valid: "Valid", active: "Valid", paid: "Valid", used: "Used", checked_in: "Used", refunded: "Refunded", cancelled: "Cancelled", resold: "Resold", transferred: "Transferred" };

// A member's real tickets, newest event first. Each opens the existing ticket page (QR code).
export default async function MyTicketsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/my-tickets");
  const tab = (await searchParams).tab === "past" ? "past" : "upcoming";

  const { data, error } = await supabase
    .from("tickets")
    .select("id, status, tier_name, price_pence, checked_in_at, created_at, events(id, title, start_date, venue_name, venue_city, hero_image)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.events);
  const now = nowMs();
  const upcoming = rows.filter((r) => new Date(r.events!.start_date).getTime() >= now - 6 * 3600 * 1000).sort((a, b) => +new Date(a.events!.start_date) - +new Date(b.events!.start_date));
  const past = rows.filter((r) => !upcoming.includes(r));
  const list = tab === "past" ? past : upcoming;

  const chip = (on: boolean) => `px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`;
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block">
          <Sidebar />
        </aside>
        <main className="col-span-12 lg:col-span-9 space-y-5 min-w-0">
          <section className={`${card} p-6`}>
            <h1 className="font-bold text-gray-900 dark:text-white text-2xl flex items-center gap-2"><Ticket className="w-6 h-6 text-emerald-600" aria-hidden="true" /> My tickets</h1>
            <p className="text-sm text-gray-500 mt-1">Tickets you&apos;ve bought on GRID. Open one to show its QR code at the door.</p>
            <nav className="mt-4 flex gap-2" aria-label="Tickets">
              <Link href="/my-tickets" aria-current={tab === "upcoming" ? "page" : undefined} className={chip(tab === "upcoming")}>Upcoming <span className={tab === "upcoming" ? "text-emerald-100" : "text-gray-400"}>{upcoming.length}</span></Link>
              <Link href="/my-tickets?tab=past" aria-current={tab === "past" ? "page" : undefined} className={chip(tab === "past")}>Past <span className={tab === "past" ? "text-emerald-100" : "text-gray-400"}>{past.length}</span></Link>
            </nav>
          </section>

          {error ? (
            <p className={`${card} p-8 text-center text-gray-600 dark:text-gray-400`}>Your tickets couldn&apos;t be loaded right now. Please try again in a minute.</p>
          ) : list.length === 0 ? (
            <section className={`${card} p-8 sm:p-12 text-center`}>
              <span className="w-12 h-12 mx-auto rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Ticket className="w-6 h-6" /></span>
              <p className="font-bold text-gray-900 dark:text-white mt-3">{tab === "past" ? "No past tickets" : "No upcoming tickets"}</p>
              <p className="text-sm text-gray-500 mt-1">Find something to go to and your tickets will appear here.</p>
              <Link href="/whats-on" className="mt-4 inline-block px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">See what&apos;s on</Link>
            </section>
          ) : (
            <ul className="space-y-3">
              {list.map((t) => {
                const e = t.events!;
                const status = STATUS[(t.checked_in_at ? "used" : t.status ?? "valid").toLowerCase()] ?? t.status ?? "Valid";
                return (
                  <li key={t.id}>
                    <Link href={`/tickets/${t.id}`} className={`${card} flex gap-4 p-3 hover:border-emerald-400 transition-colors`}>
                      {e.hero_image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={e.hero_image} alt="" className="w-24 h-24 rounded-xl object-cover flex-none" />
                      ) : (
                        <span className="w-24 h-24 rounded-xl bg-gradient-to-br from-emerald-700 to-zinc-900 text-white grid place-items-center flex-none" aria-hidden="true"><Ticket className="w-8 h-8" /></span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400"><CalendarDays className="inline w-3.5 h-3.5 mr-1" aria-hidden="true" />{when(e.start_date)}</span>
                        <span className="block font-bold text-gray-900 dark:text-white mt-0.5 truncate">{e.title}</span>
                        {(e.venue_name || e.venue_city) && <span className="block text-sm text-gray-500 truncate"><MapPin className="inline w-3.5 h-3.5 mr-0.5" aria-hidden="true" />{[e.venue_name, e.venue_city].filter(Boolean).join(", ")}</span>}
                        <span className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span className={`px-2 py-0.5 rounded-full font-bold ${status === "Valid" ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300" : "bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300"}`}>{status}</span>
                          {t.tier_name && <span className="text-gray-500">{t.tier_name}</span>}
                          {t.price_pence != null && <span className="text-gray-500">£{(t.price_pence / 100).toFixed(2)}</span>}
                        </span>
                      </span>
                      <span className="self-center text-sm font-bold text-emerald-700 dark:text-emerald-400 flex-none">View</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </main>
      </div>
    </div>
  );
}
