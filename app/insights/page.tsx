import Link from "next/link";
import { redirect } from "next/navigation";
import { BarChart3, ExternalLink, Lock, MousePointerClick, UserRound, Users } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { getEntitlements } from "@/lib/entitlements/server";
import { loadInsights, type PlatformCard } from "@/lib/insights/server";
import { PERIODS, pickPeriod } from "@/lib/insights/stats";
import InsightsChart from "./InsightsChart";
import ReportCard from "./ReportCard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Insights | GRID", description: "Visits, clicks, fans and your platforms, in one place." };

const nf = (n: number | null | undefined) => (n === null || n === undefined ? "–" : n.toLocaleString("en-GB"));
const compact = (n: number | null | undefined) => (n === null || n === undefined ? "–" : Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(n));
const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";

function Change({ v }: { v: number | null }) {
  if (v === null) return <span className="text-gray-500">no earlier data</span>;
  const up = v >= 0;
  return <span className={up ? "text-emerald-700 dark:text-emerald-400 font-semibold" : "text-gray-600 dark:text-gray-400 font-semibold"}>{up ? "▲" : "▼"} {Math.abs(v)}%<span className="sr-only">{up ? " up" : " down"}</span> <span className="font-normal text-gray-500">vs previous</span></span>;
}

function Ranked({ title, rows, unit }: { title: string; rows: { name: string; count: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className={`${card} p-5`}>
      <h2 className="font-bold text-gray-900 dark:text-white">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">Nothing yet in this period.</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="flex justify-between gap-3 text-sm"><span className="truncate text-gray-700 dark:text-gray-300">{r.name}</span><span className="font-bold text-gray-900 dark:text-white tabular-nums">{nf(r.count)} <span className="sr-only">{unit}</span></span></div>
              <div className="mt-1 h-1.5 rounded-full bg-gray-100 dark:bg-zinc-800" aria-hidden="true"><div className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500" style={{ width: `${(r.count / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const PLAT = { youtube: { name: "YouTube", dot: "#FF0000" }, spotify: { name: "Spotify", dot: "#1DB954" } } as const;

function PlatformRow({ p }: { p: PlatformCard }) {
  const meta = PLAT[p.platform];
  const diff = (a?: number | null, b?: number | null) => (a != null && b != null && a !== b ? `${a > b ? "+" : ""}${compact(a - b)}` : null);
  const head = <span className="inline-flex items-center gap-2 font-semibold text-gray-900 dark:text-white"><span className="w-2.5 h-2.5 rounded-full" style={{ background: meta.dot }} aria-hidden="true" />{meta.name}</span>;
  if (p.status === "not_linked")
    return <li className="flex items-center justify-between gap-3 py-3">{head}<Link href="/settings" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Add your {meta.name} link →</Link></li>;
  if (p.status === "no_keys" || !p.now)
    return <li className="flex items-center justify-between gap-3 py-3">{head}<span className="text-sm text-gray-500">{p.status === "no_keys" ? "Coming soon" : "Couldn't load right now"}</span></li>;
  const fDiff = diff(p.now.followers, p.before?.followers);
  return (
    <li className="py-3">
      <div className="flex items-center justify-between gap-3">{head}{p.now.url && <a href={p.now.url} target="_blank" rel="noopener noreferrer" className="text-xs text-gray-500 hover:text-emerald-700 inline-flex items-center gap-1">{p.now.name} <ExternalLink className="w-3 h-3" aria-hidden="true" /></a>}</div>
      <dl className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
        <div><dt className="text-xs text-gray-500">{p.platform === "youtube" ? "Subscribers" : "Followers"}</dt><dd className="font-bold text-gray-900 dark:text-white">{nf(p.now.followers)} {fDiff && <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{fDiff}</span>}</dd></div>
        {p.platform === "youtube" ? (
          <>
            <div><dt className="text-xs text-gray-500">Total views</dt><dd className="font-bold text-gray-900 dark:text-white">{compact(p.now.views)} {diff(p.now.views, p.before?.views) && <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{diff(p.now.views, p.before?.views)}</span>}</dd></div>
            <div><dt className="text-xs text-gray-500">Videos</dt><dd className="font-bold text-gray-900 dark:text-white">{nf(p.now.videos)}</dd></div>
          </>
        ) : (
          <div><dt className="text-xs text-gray-500">Spotify popularity</dt><dd className="font-bold text-gray-900 dark:text-white">{p.now.popularity ?? "–"}<span className="text-xs font-normal text-gray-500"> / 100</span></dd></div>
        )}
      </dl>
    </li>
  );
}

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/insights");
  const ent = await getEntitlements(user.id);
  const maxDays = ent.features.insights_days;
  const days = pickPeriod((await searchParams).days, maxDays);

  let d;
  try {
    d = await loadInsights(user.id, days);
  } catch {
    return <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen p-6"><p className={`${card} max-w-xl mx-auto p-8 text-center text-gray-600 dark:text-gray-400`}>Insights are being set up. Please check back soon.</p></div>;
  }
  const s = d.summary;
  const kpis = [
    { label: "Visits", value: s.current.views, change: s.change.views, Icon: BarChart3 },
    { label: "People", value: s.current.visitors, change: s.change.visitors, Icon: UserRound },
    { label: "Link clicks", value: s.current.clicks, change: s.change.clicks, Icon: MousePointerClick, extra: `${s.current.ctr}% of visits` },
    { label: "Fans on your list", value: d.fans.total, change: null, Icon: Users, extra: `+${d.fans.new} this period` },
  ];
  const chip = (on: boolean) => `px-3.5 py-1.5 rounded-full text-sm font-semibold border ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`;
  const empty = s.current.views === 0 && s.previous.views === 0;

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen print:bg-white">
      <style>{`@media print { header, footer, nav[aria-label="Main"], #grid-guide, [aria-controls="grid-guide"] { display: none !important; } }`}</style>
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block print:hidden">
          <Sidebar />
        </aside>
        <main className="col-span-12 lg:col-span-9 space-y-5 min-w-0 print:col-span-12">
          <section className={`${card} p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="font-bold text-gray-900 dark:text-white text-2xl flex items-center gap-2"><BarChart3 className="w-6 h-6 text-emerald-600" aria-hidden="true" /> Insights</h1>
                <p className="text-sm text-gray-500 mt-1">How your GRID Link and platforms are doing. Last {days} days{d.profile?.username ? <> · <Link href={`/@${d.profile.username}`} className="underline hover:text-emerald-700">/@{d.profile.username}</Link></> : null}</p>
              </div>
              <nav className="flex flex-wrap gap-2 print:hidden" aria-label="Period">
                {PERIODS.map((p) =>
                  p <= maxDays ? (
                    <Link key={p} href={`/insights?days=${p}`} aria-current={p === days ? "page" : undefined} className={chip(p === days)}>{p === 365 ? "12 months" : `${p} days`}</Link>
                  ) : (
                    <Link key={p} href="/pro" className={`${chip(false)} inline-flex items-center gap-1 text-gray-400`} title="Longer history is part of GRID Pro"><Lock className="w-3 h-3" aria-hidden="true" />{p === 365 ? "12 months" : `${p} days`}<span className="sr-only"> (Pro)</span></Link>
                  )
                )}
              </nav>
            </div>
          </section>

          {empty && (
            <section className={`${card} p-5 text-sm text-gray-700 dark:text-gray-300`}>
              <p className="font-bold text-gray-900 dark:text-white">No visits yet</p>
              <p className="mt-1">Put your GRID Link in your Instagram, TikTok and YouTube bio, and visits and clicks will show up here. <Link href="/link" className="font-bold text-emerald-700 dark:text-emerald-400 underline">Set up your GRID Link</Link></p>
            </section>
          )}

          <section className="grid grid-cols-2 xl:grid-cols-4 gap-3" aria-label="Totals">
            {kpis.map(({ label, value, change, Icon, extra }) => (
              <div key={label} className={`${card} p-4`}>
                <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" aria-hidden="true" /> {label}</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">{nf(value)}</p>
                <p className="text-xs mt-0.5">{label === "Fans on your list" ? <span className="text-gray-500">{extra}</span> : <><Change v={change} />{extra && <span className="block text-gray-500">{extra}</span>}</>}</p>
              </div>
            ))}
          </section>

          <section className={`${card} p-5`}>
            <h2 className="font-bold text-gray-900 dark:text-white">Visits and link clicks per day</h2>
            <div className="mt-3"><InsightsChart series={s.series} /></div>
          </section>

          <div className="grid md:grid-cols-2 gap-5">
            <Ranked title="Top links" rows={s.topLinks} unit="clicks" />
            <Ranked title="Where visitors come from" rows={s.sources} unit="visits" />
          </div>

          <section className={`${card} p-5`}>
            <h2 className="font-bold text-gray-900 dark:text-white">Your platforms</h2>
            <p className="text-xs text-gray-500 mt-0.5">Public numbers, updated once a day. Growth is compared with the start of this period.</p>
            <ul className="mt-1 divide-y divide-gray-100 dark:divide-zinc-800">{d.platforms.map((p) => <PlatformRow key={p.platform} p={p} />)}</ul>
            <p className="mt-2 text-[11px] text-gray-500">Streams and royalty money aren&apos;t shared publicly by Spotify or Apple: import your statements in <Link href="/royalties" className="underline font-semibold">Royalties</Link>. YouTube numbers come from YouTube API Services (<a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="underline">YouTube Terms</a>, <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="underline">Google Privacy Policy</a>); Spotify numbers come from the Spotify Web API.</p>
          </section>

          <ReportCard days={days} initial={(d.report?.content as never) ?? null} initialDate={d.report?.created_at ?? null} canAi={!!ent.features.insights_ai_report} />
        </main>
      </div>
    </div>
  );
}
