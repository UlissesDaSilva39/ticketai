import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth/require-admin";
import { slotLabel } from "@/lib/support/schedule";
import { BookingActions, HoursEditor, RequestActions, type Day } from "./SupportControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Support | GRID admin" };

type Req = { id: string; ref: string; name: string; email: string; question: string; transcript: { role: string; content: string }[]; summary: string | null; topic: string | null; urgency: string; status: string; reply: string | null; replied_at: string | null; created_at: string };
type Booking = { id: string; name: string; email: string; topic: string | null; starts_at: string; ends_at: string; status: string };

/** Current time, read outside render for the "recent bookings" cut-off. */
function nowMs() {
  return Date.now();
}
const ago = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function AdminSupportPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/admin/support");
  if (!(await isAdmin(user.id))) redirect("/unauthorized");
  const tab = (await searchParams).tab === "done" ? "done" : "open";

  const admin = createAdminClient();
  const [reqRes, bookRes, hoursRes] = await Promise.all([
    admin.from("support_requests").select("id, ref, name, email, question, transcript, summary, topic, urgency, status, reply, replied_at, created_at").in("status", tab === "open" ? ["open"] : ["answered", "closed"]).order("created_at", { ascending: tab === "open" }).limit(100),
    admin.from("support_bookings").select("id, name, email, topic, starts_at, ends_at, status").gte("starts_at", new Date(nowMs() - 86400000).toISOString()).order("starts_at").limit(100),
    admin.from("support_availability").select("weekday, start_time, end_time, slot_minutes, active").order("created_at"),
  ]);
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5";
  const notReady = reqRes.error || bookRes.error || hoursRes.error;
  const requests = (reqRes.data ?? []) as Req[];
  const bookings = (bookRes.data ?? []) as Booking[];
  const days: Day[] = [1, 2, 3, 4, 5, 6, 0].map((w) => {
    const r = (hoursRes.data ?? []).find((h) => h.weekday === w);
    return { weekday: w, active: !!r?.active, start_time: (r?.start_time ?? "10:00").slice(0, 5), end_time: (r?.end_time ?? "16:00").slice(0, 5), slot_minutes: r?.slot_minutes ?? 30 };
  });
  const urgent = "bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300";
  const chip = (on: boolean) => `px-4 py-2 rounded-full text-sm font-semibold border ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Support</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">Questions Remi passed to the team, booked calls, and the hours people can book. Replies are emailed to the customer.</p>
        </div>
        {notReady ? (
          <p className={`${card} text-gray-600 dark:text-gray-400`}>Support isn&apos;t set up yet. Run supabase/migrations/20261211000000_support.sql in the Supabase SQL Editor.</p>
        ) : (
          <>
            <section className={`${card} space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Questions for the team</h2>
                <nav className="flex gap-2" aria-label="Requests">
                  <Link href="/admin/support" aria-current={tab === "open" ? "page" : undefined} className={chip(tab === "open")}>Waiting</Link>
                  <Link href="/admin/support?tab=done" aria-current={tab === "done" ? "page" : undefined} className={chip(tab === "done")}>Answered</Link>
                </nav>
              </div>
              {requests.length === 0 ? (
                <p className="text-sm text-gray-500">{tab === "open" ? "Nothing waiting. Nice work." : "No answered requests yet."}</p>
              ) : (
                <ul className="space-y-4">
                  {requests.map((r) => (
                    <li key={r.id} className="border border-gray-200 dark:border-zinc-800 rounded-xl p-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-gray-700 dark:text-gray-300">{r.ref}</span>
                        {r.topic && <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 font-bold capitalize">{r.topic}</span>}
                        {r.urgency === "high" && <span className={`px-2 py-0.5 rounded-full font-bold ${urgent}`}>Urgent</span>}
                        <span className="text-gray-500">{ago(r.created_at)}</span>
                      </div>
                      <p className="mt-2 font-semibold text-gray-900 dark:text-white">{r.name} <span className="font-normal text-gray-500">&lt;{r.email}&gt;</span></p>
                      {r.summary && <p className="mt-2 text-sm rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 text-gray-700 dark:text-gray-300"><span className="font-bold">AI summary:</span> {r.summary}</p>}
                      <p className="mt-2 text-sm text-gray-800 dark:text-gray-200 whitespace-pre-line">{r.question}</p>
                      {r.transcript?.length > 0 && (
                        <details className="mt-2 text-sm">
                          <summary className="cursor-pointer text-gray-500 hover:text-emerald-700">Chat with Remi before this ({r.transcript.length} messages)</summary>
                          <ul className="mt-2 space-y-1">
                            {r.transcript.map((t, i) => (
                              <li key={i} className="text-gray-700 dark:text-gray-300"><span className="font-bold">{t.role === "user" ? "Customer" : "Remi"}:</span> {t.content}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                      {r.reply && <p className="mt-3 text-sm border-l-4 border-emerald-500 pl-3 text-gray-700 dark:text-gray-300 whitespace-pre-line"><span className="font-bold">Our reply{r.replied_at ? ` (${ago(r.replied_at)})` : ""}:</span> {r.reply}</p>}
                      <RequestActions id={r.id} status={r.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={`${card} space-y-4`}>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Booked calls</h2>
              {bookings.length === 0 ? (
                <p className="text-sm text-gray-500">No calls booked yet.</p>
              ) : (
                <ul className="divide-y divide-gray-100 dark:divide-zinc-800">
                  {bookings.map((b) => (
                    <li key={b.id} className="py-3 flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-900 dark:text-white">{slotLabel(b.starts_at)} <span className="font-normal text-gray-500">· {Math.round((+new Date(b.ends_at) - +new Date(b.starts_at)) / 60000)} min · UK time</span></p>
                        <p className="text-sm text-gray-600 dark:text-gray-400">{b.name} &lt;{b.email}&gt;{b.topic ? ` · ${b.topic}` : ""}</p>
                      </div>
                      <BookingActions id={b.id} status={b.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={`${card} space-y-4`}>
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Hours people can book</h2>
                <p className="text-sm text-gray-500">UK time. People can book from 12 hours ahead up to two weeks ahead.</p>
              </div>
              <HoursEditor initial={days} />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
