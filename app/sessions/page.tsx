import Link from "next/link";
import { BadgeCheck, GraduationCap, Headphones, MessageSquare, Mic2, Radio, Users, type LucideIcon } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { LiveDot } from "@/components/live/icons";
import LiveThumb from "@/components/live/LiveThumb";
import RemindButton from "@/components/sessions/RemindButton";
import { snapshotBucket, snapshotUrl } from "@/lib/live/catalog";
import { displayName } from "@/lib/live/server";
import { SESSION_FORMATS, isSessionFormat, sessionFormatLabel, sessionWhen } from "@/lib/live/sessions";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "GRID Sessions | Studio sessions, masterclasses and A&R feedback, live",
  description: "Live studio sessions, masterclasses, Q&As, A&R listening sessions and panels from working music professionals.",
};

const ICONS: Record<string, LucideIcon> = { studio: Headphones, masterclass: GraduationCap, qa: MessageSquare, anr: Mic2, panel: Users };
const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800";
type Row = { id: string; host_id: string; title: string; format: string; provider: "youtube" | "twitch"; provider_ref: string; status: string; scheduled_for: string | null; started_at: string | null };
type Host = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; headline: string | null };
/** Scheduled sessions that started up to an hour ago still show as "coming up". */
const recentCutoff = () => new Date(Date.now() - 60 * 60 * 1000).toISOString();

function Avatar({ h, size = "w-10 h-10" }: { h: Host | undefined; size?: string }) {
  return (
    <span className={`${size} rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 overflow-hidden grid place-items-center font-bold text-sm flex-none`}>
      {h?.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={h.avatar_url} alt="" className="w-full h-full object-cover" />
      ) : (
        displayName(h)[0]
      )}
    </span>
  );
}

function FormatIcon({ format }: { format: string }) {
  const Icon = ICONS[format] ?? Radio;
  return <Icon className="w-4 h-4 text-emerald-600 mt-0.5 flex-none" aria-hidden="true" />;
}

export default async function SessionsPage({ searchParams }: { searchParams: Promise<{ format?: string }> }) {
  const { format: f } = await searchParams;
  const format = isSessionFormat(f) ? f : null;
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const cols = "id, host_id, title, format, provider, provider_ref, status, scheduled_for, started_at";
  const base = () => {
    const q = supabase.from("live_streams").select(cols).not("format", "is", null);
    return format ? q.eq("format", format) : q;
  };
  const [liveRes, soonRes] = await Promise.all([
    base().eq("status", "live").order("started_at", { ascending: false }).limit(12),
    base().eq("status", "scheduled").gt("scheduled_for", recentCutoff()).order("scheduled_for", { ascending: true }).limit(18),
  ]);
  const notReady = !!liveRes.error;
  const live = (liveRes.data ?? []) as Row[];
  const soon = (soonRes.data ?? []) as Row[];

  const admin = createAdminClient();
  const hostIds = [...new Set([...live, ...soon].map((r) => r.host_id))];
  const soonIds = soon.map((r) => r.id);
  const [{ data: hosts }, { data: rsvps }] = await Promise.all([
    hostIds.length ? admin.from("profiles").select("id, full_name, username, avatar_url, headline").in("id", hostIds) : Promise.resolve({ data: [] as Host[] }),
    soonIds.length ? admin.from("live_rsvps").select("stream_id, user_id").in("stream_id", soonIds).limit(20000) : Promise.resolve({ data: [] as { stream_id: string; user_id: string }[] }),
  ]);
  const hostById = new Map(((hosts ?? []) as Host[]).map((h) => [h.id, h]));
  const going = new Map<string, number>();
  const mine = new Set<string>();
  for (const r of rsvps ?? []) {
    going.set(r.stream_id, (going.get(r.stream_id) ?? 0) + 1);
    if (user && r.user_id === user.id) mine.add(r.stream_id);
  }
  const bucket = snapshotBucket();
  const [featured, ...moreLive] = live;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-8 sm:py-12 px-4">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className={`${card} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white">GRID Sessions</h1>
              <p className="text-gray-600 dark:text-gray-400 mt-1">Live studio sessions, masterclasses and A&amp;R feedback from working music professionals.</p>
            </div>
            <Link href={`/sessions/new${format ? `?format=${format}` : ""}`} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-700 transition-colors">
              <Radio className="w-4 h-4" aria-hidden="true" /> Host a session
            </Link>
          </div>
          <nav aria-label="Session formats" className="mt-5 flex gap-2 overflow-x-auto sm:flex-wrap pb-1">
            <Link href="/sessions" aria-current={!format ? "page" : undefined} className={`flex-none inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold border ${!format ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 bg-white dark:bg-zinc-900 hover:border-emerald-500"}`}>All</Link>
            {SESSION_FORMATS.map((x) => {
              const Icon = ICONS[x.id];
              const on = format === x.id;
              return (
                <Link key={x.id} href={`/sessions?format=${x.id}`} aria-current={on ? "page" : undefined} className={`flex-none inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold border ${on ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 bg-white dark:bg-zinc-900 hover:border-emerald-500"}`}>
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" /> {x.short}
                </Link>
              );
            })}
          </nav>

          {notReady ? (
            <p className="mt-6 rounded-xl bg-gray-50 dark:bg-zinc-800 p-6 text-center text-gray-600 dark:text-gray-400">GRID Sessions are being switched on. Please check back soon.</p>
          ) : (
            <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 space-y-4 min-w-0">
                {featured ? (
                  <Link href={`/live/${featured.id}`} className="block rounded-xl overflow-hidden border border-gray-200 dark:border-zinc-800 hover:border-emerald-400 transition-colors">
                    <div className="relative aspect-video bg-gradient-to-br from-gray-800 to-gray-950 grid place-items-center text-white overflow-hidden">
                      <LiveThumb src={snapshotUrl({ provider: featured.provider, ref: featured.provider_ref }, bucket)} className="z-10" />
                      <span className="absolute z-20 top-3 left-3 bg-red-600 text-white text-[11px] font-bold px-2 py-1 rounded inline-flex items-center gap-1.5"><LiveDot /> LIVE · {sessionFormatLabel(featured.format)}</span>
                    </div>
                    <div className="p-4 flex items-center justify-between gap-3 bg-white dark:bg-zinc-900">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar h={hostById.get(featured.host_id)} />
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 dark:text-white truncate">{featured.title}</p>
                          <p className="text-xs text-gray-500 truncate">{[displayName(hostById.get(featured.host_id)), hostById.get(featured.host_id)?.headline].filter(Boolean).join(" · ")}</p>
                        </div>
                      </div>
                      <span className="flex-none bg-emerald-600 text-white text-sm font-bold px-4 py-2 rounded-full">Join free</span>
                    </div>
                  </Link>
                ) : (
                  <div className="rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 p-8 text-center">
                    <p className="font-semibold text-gray-900 dark:text-white">No {format ? sessionFormatLabel(format)!.toLowerCase() : "session"} is live right now.</p>
                    <p className="text-sm text-gray-500 mt-1">Tap Remind me on one coming up, or host your own and get paid in tips and bookings.</p>
                    <Link href="/sessions/new" className="inline-flex items-center gap-2 mt-4 px-5 py-2.5 rounded-full font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-700"><Radio className="w-4 h-4" aria-hidden="true" /> Host a session</Link>
                  </div>
                )}
                {moreLive.length > 0 && (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {moreLive.map((r) => (
                      <li key={r.id}>
                        <Link href={`/live/${r.id}`} className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 hover:border-emerald-400">
                          <Avatar h={hostById.get(r.host_id)} />
                          <span className="min-w-0">
                            <span className="text-[10px] font-bold uppercase text-red-600 inline-flex items-center gap-1"><LiveDot /> Live · {sessionFormatLabel(r.format)}</span>
                            <span className="block text-sm font-bold text-gray-900 dark:text-white truncate">{r.title}</span>
                            <span className="block text-xs text-gray-500 truncate">{displayName(hostById.get(r.host_id))}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <section aria-label="Coming up" className="space-y-3 min-w-0">
                <h2 className="text-sm font-bold text-gray-900 dark:text-white">Coming up</h2>
                {soon.length === 0 && <p className="text-sm text-gray-500 rounded-xl border border-gray-200 dark:border-zinc-800 p-4">Nothing scheduled yet. Be the first to host one.</p>}
                {soon.map((r) => {
                  const h = hostById.get(r.host_id);
                  return (
                    <div key={r.id} className="rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3">
                      <Link href={`/live/${r.id}`} className="text-sm font-bold text-gray-900 dark:text-white flex items-start gap-1.5 hover:underline"><FormatIcon format={r.format} />{r.title}</Link>
                      <p className="text-xs text-gray-500 mt-1">{[sessionFormatLabel(r.format), displayName(h), sessionWhen(r.scheduled_for)].filter(Boolean).join(" · ")}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <RemindButton id={r.id} initialMine={mine.has(r.id)} initialGoing={going.get(r.id) ?? 0} signedIn={!!user} isHost={user?.id === r.host_id} showCount className="flex-1 px-3 py-1.5" />
                        <Link href={`/live/${r.id}`} className="flex-1 text-center bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-1.5 rounded-full">Details</Link>
                      </div>
                    </div>
                  );
                })}
              </section>
            </div>
          )}
        </header>

        <section className="grid gap-4 md:grid-cols-3">
          {[
            [MessageSquare, "Ask and get answers", "Questions are voted up by the room, so the host answers what most people want to know."],
            [BadgeCheck, "Learn from working pros", "Producers, engineers, A&Rs and promoters. Follow them, see their profile, and hire them straight from the session."],
            [Radio, "Host and get paid", "Tips (you keep 70%), bookings for your services and sales of your beats, licences and merch, all during the session."],
          ].map(([Icon, t, d]) => {
            const I = Icon as LucideIcon;
            return (
              <div key={t as string} className={`${card} p-5`}>
                <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center mb-3" aria-hidden="true"><I className="w-5 h-5" /></span>
                <p className="font-bold text-gray-900 dark:text-white">{t as string}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{d as string}</p>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
