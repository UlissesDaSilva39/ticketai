import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import TicketQR from "@/components/tickets/TicketQR";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ticket",
  description: "Your GRID ticket.",
};

type Props = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type TicketRow = {
  id: string;
  user_id: string;
  event_id: string;
  status: string | null;
  created_at: string;
  qr_code?: string | null;
  qr_token?: string | null;
  ticket_type?: string | null;
  price?: number | string | null;
  checked_in_at: string | null;
  tier_name?: string | null;
  price_pence?: number | null;
};

type EventRow = {
  id: string;
  title: string;
  start_date: string;
  end_date: string | null;
  hero_image: string | null;
  venue_id: string | null;
  status: string | null;
};

type VenueRow = {
  id: string;
  name: string | null;
  city: string | null;
  address: string | null;
};

export default async function TicketDetailPage({ params }: Props) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/tickets/" + id);

  const { data: ticket } = await supabase
    .from("tickets")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!ticket) notFound();
  const t = ticket as TicketRow;

  // Only the owner can view
  if (t.user_id !== user.id) {
    return (
      <div className="bg-gray-50 dark:bg-gray-950 min-h-screen pb-32">
        <div className="mx-auto max-w-[1400px] px-6 py-6 grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-3"><Sidebar /></div>
          <main className="col-span-12 lg:col-span-9 min-w-0">
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-12 text-center">
              <p className="text-gray-900 dark:text-gray-100 font-medium mb-1">Not your ticket</p>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">
                Only the ticket owner can view this page.
              </p>
              <Link href="/my-tickets" className="inline-block rounded-full bg-black text-white text-sm font-semibold px-6 py-2 hover:bg-gray-800">
                Back to My Tickets
              </Link>
            </div>
          </main>
        </div>
      </div>
    );
  }

  // Fetch event
  const { data: eventRow } = await supabase
    .from("events")
    .select("id, title, start_date, end_date, hero_image, venue_id, status")
    .eq("id", t.event_id)
    .maybeSingle();

  const event = (eventRow as EventRow) || null;

  // Fetch venue
  let venue: VenueRow | null = null;
  if (event?.venue_id) {
    const { data: v } = await supabase
      .from("venues")
      .select("id, name, city, address")
      .eq("id", event.venue_id)
      .maybeSingle();
    venue = (v as VenueRow) || null;
  }

  const start = event?.start_date ? new Date(event.start_date) : null;
  const dateStr = start
    ? start.toLocaleDateString("en-GB", {
        timeZone: "Europe/London",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";
  const timeStr = start
    ? start.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" })
    : "";

  const isReturned = ["returned", "resold", "refunded", "cancelled"].includes(t.status ?? "");
  const voidLabel = t.status === "refunded" ? "Refunded" : t.status === "cancelled" ? "Cancelled" : t.status === "resold" ? "Resold" : "Returned";
  const isCheckedIn = !!t.checked_in_at || t.status === "used";
  // The door scanner checks this code (the same one as on the email PDF and wallet pass).
  const code = t.qr_code || t.qr_token || t.id;
  const qrValue = "GRID-TICKET:" + t.id + ":" + code;
  const tierName = t.tier_name || t.ticket_type || null;
  const pricePence = typeof t.price_pence === "number" ? t.price_pence : t.price !== null && t.price !== undefined && t.price !== "" && Number.isFinite(Number(t.price)) ? Math.round(Number(t.price) * 100) : null;

  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen pb-32">
      <div className="mx-auto max-w-[1400px] px-6 py-6 grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-3"><Sidebar /></div>

        <main className="col-span-12 lg:col-span-9 min-w-0">
          <nav className="mb-4 text-xs text-gray-500 dark:text-gray-400">
            <Link href="/my-tickets" className="hover:text-black dark:hover:text-white">My Tickets</Link>
            <span className="mx-2">/</span>
            <span className="text-gray-800 dark:text-gray-200">{event?.title || "Ticket"}</span>
          </nav>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden">
            {/* Header strip */}
            <div className="bg-gradient-to-br from-gray-900 via-gray-900 to-black text-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-[0.3em] text-white/50 mb-2">
                    {isReturned ? voidLabel.toUpperCase() : isCheckedIn ? "CHECKED IN" : "ADMIT ONE"}
                  </p>
                  <h1
                    className="text-3xl md:text-4xl font-bold uppercase leading-tight truncate"
                    style={{ fontFamily: "var(--font-antonio)" }}
                  >
                    {event?.title || "Event"}
                  </h1>
                  <p className="text-white/70 mt-2 text-sm">
                    {dateStr}{timeStr ? " · " + timeStr : ""}
                  </p>
                  {venue ? (
                    <p className="text-white/50 text-sm mt-1">
                      {venue.name}{venue.city ? " · " + venue.city : ""}
                    </p>
                  ) : null}
                </div>

                <div className="text-right shrink-0">
                  {isReturned ? (
                    <span className="inline-block rounded-full bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-bold uppercase tracking-wider px-3 py-1.5">
                      {voidLabel}
                    </span>
                  ) : isCheckedIn ? (
                    <span className="inline-block rounded-full bg-blue-500/20 border border-blue-400/40 text-blue-200 text-xs font-bold uppercase tracking-wider px-3 py-1.5">
                      Checked in
                    </span>
                  ) : (
                    <span className="inline-block rounded-full bg-green-500/20 border border-green-400/40 text-green-200 text-xs font-bold uppercase tracking-wider px-3 py-1.5">
                      Valid
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Body: QR on left, details on right */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 p-6 md:p-8">
              <div className="flex flex-col items-center justify-center">
                <TicketQR value={qrValue} size={260} />
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-3 text-center max-w-xs">
                  Show this at the door. Each QR is unique to this ticket.
                </p>
                <p className="text-[10px] font-mono text-gray-400 mt-1 break-all text-center max-w-xs">
                  {t.id.slice(0, 8)} · {code.slice(0, 12)}
                </p>
              </div>

              <div className="flex flex-col">
                <h2
                  className="text-lg font-bold uppercase mb-3"
                  style={{ fontFamily: "var(--font-antonio)" }}
                >
                  Ticket details
                </h2>

                <dl className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-gray-500 dark:text-gray-400">Event</dt>
                    <dd className="font-semibold text-right">{event?.title || "—"}</dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-gray-500 dark:text-gray-400">Date</dt>
                    <dd className="font-semibold text-right">{dateStr || "—"}</dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-gray-500 dark:text-gray-400">Time</dt>
                    <dd className="font-semibold text-right">{timeStr || "—"}</dd>
                  </div>
                  {venue ? (
                    <>
                      <div className="flex justify-between py-2.5">
                        <dt className="text-gray-500 dark:text-gray-400">Venue</dt>
                        <dd className="font-semibold text-right">{venue.name || "—"}</dd>
                      </div>
                      {venue.address ? (
                        <div className="flex justify-between py-2.5">
                          <dt className="text-gray-500 dark:text-gray-400">Address</dt>
                          <dd className="font-semibold text-right max-w-[60%]">{venue.address}</dd>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                  {tierName ? (
                    <div className="flex justify-between py-2.5">
                      <dt className="text-gray-500 dark:text-gray-400">Ticket type</dt>
                      <dd className="font-semibold text-right">{tierName}</dd>
                    </div>
                  ) : null}
                  {pricePence !== null ? (
                    <div className="flex justify-between py-2.5">
                      <dt className="text-gray-500 dark:text-gray-400">Paid</dt>
                      <dd className="font-semibold text-right">
                        £{(pricePence / 100).toFixed(2)}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between py-2.5">
                    <dt className="text-gray-500 dark:text-gray-400">Purchased</dt>
                    <dd className="font-semibold text-right">
                      {new Date(t.created_at).toLocaleDateString("en-GB")}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-gray-500 dark:text-gray-400">Ticket ID</dt>
                    <dd className="font-mono text-xs text-right">{t.id.slice(0, 12)}</dd>
                  </div>
                </dl>

                {!isReturned && !isCheckedIn ? (
                  <div className="mt-6 flex flex-wrap gap-3">
                    <a
                      href={event ? "/event/" + event.id : "#"}
                      className="rounded-full bg-black text-white text-sm font-semibold px-5 py-2 hover:bg-gray-800"
                    >
                      View event
                    </a>
                    <button
                      type="button"
                      className="rounded-full border border-gray-300 text-gray-800 dark:text-gray-200 text-sm font-semibold px-5 py-2 hover:border-gray-400"
                      // download via browser — no server action needed
                    >
                      Save as image
                    </button>
                  </div>
                ) : null}

                {isReturned ? (
                  <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    This ticket was {voidLabel.toLowerCase()}. It can no longer be used for entry.
                  </div>
                ) : null}

                {isCheckedIn ? (
                  <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-700">
                    {t.checked_in_at ? `This ticket was already scanned on ${new Date(t.checked_in_at).toLocaleString("en-GB", { timeZone: "Europe/London" })}.` : "This ticket was already scanned at the door."}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="mt-6 text-center">
            <Link href="/my-tickets" className="text-sm underline text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white">
              ← Back to My Tickets
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}
