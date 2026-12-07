import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, CalendarRange, Coins, FileSpreadsheet, TrendingUp } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { getEntitlements } from "@/lib/entitlements/server";
import { loadRoyalties } from "@/lib/royalties/server";
import { CATEGORIES, SOURCES, isSource } from "@/lib/royalties/parse";
import { gbp } from "@/lib/royalties/summary";
import RoyaltiesChart from "./RoyaltiesChart";
import ImportStatement from "./ImportStatement";
import RemoveStatement from "./RemoveStatement";

// Royalties tracker: the member's own statements plus their GRID sales, in pounds.
// (This page used to show the same made-up amounts to everyone.)
export const dynamic = "force-dynamic";
export const metadata = { title: "Royalties | GRID", description: "All your music income in one place: streaming, PRS, PPL and GRID sales." };

const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const monthYear = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "");

function List({ title, rows, total }: { title: string; rows: { name: string; amount: number }[]; total: number }) {
  return (
    <section className={`${card} p-5`}>
      <h2 className="font-bold text-gray-900 dark:text-white">{title}</h2>
      {rows.length === 0 ? <p className="mt-2 text-sm text-gray-500">Nothing yet.</p> : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="flex justify-between gap-3 text-sm"><span className="truncate text-gray-700 dark:text-gray-300">{r.name}</span><span className="font-bold text-gray-900 dark:text-white tabular-nums">{gbp(r.amount)}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-gray-100 dark:bg-zinc-800" aria-hidden="true"><div className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500" style={{ width: `${total > 0 ? Math.max(2, (r.amount / rows[0].amount) * 100) : 0}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function RoyaltiesPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/royalties");
  const [ent, data] = await Promise.all([getEntitlements(user.id), loadRoyalties(user.id).catch(() => null)]);
  if (!data) return <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen p-6"><p className={`${card} max-w-xl mx-auto p-8 text-center text-gray-600 dark:text-gray-400`}>Royalties are being set up. Please check back soon.</p></div>;
  const { statements, summary: s, missing, gridLines } = data;
  const limit = ent.features.royalty_statements;
  const canImport = statements.length < limit;
  const hasData = s.all !== 0;
  const kpis = [
    { label: `This year (${new Date().getFullYear()})`, value: gbp(s.ytd), Icon: Coins },
    { label: "Last 12 months", value: gbp(s.last12), Icon: CalendarRange },
    { label: "Best month", value: s.best ? gbp(s.best.amount) : "–", sub: s.best ? monthYear(s.best.month) : "", Icon: TrendingUp },
    { label: "Statements", value: String(statements.length), sub: gridLines ? `+ ${gridLines} GRID sales` : "", Icon: FileSpreadsheet },
  ];

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block"><Sidebar /></aside>
        <main className="col-span-12 lg:col-span-9 space-y-5 min-w-0">
          <section className={`${card} p-6`}>
            <h1 className="font-bold text-gray-900 dark:text-white text-2xl flex items-center gap-2"><Coins className="w-6 h-6 text-emerald-600" aria-hidden="true" /> Royalties</h1>
            <p className="text-sm text-gray-500 mt-1">All your music income in one place. Import statements from your distributor, PRS and PPL; your GRID sales and licences are added automatically. Everything is shown in pounds.</p>
          </section>

          <section className="grid grid-cols-2 xl:grid-cols-4 gap-3" aria-label="Totals">
            {kpis.map(({ label, value, sub, Icon }) => (
              <div key={label} className={`${card} p-4`}>
                <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" aria-hidden="true" /> {label}</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">{value}</p>
                {sub && <p className="text-xs text-gray-500">{sub}</p>}
              </div>
            ))}
          </section>

          {hasData ? (
            <section className={`${card} p-5`}>
              <h2 className="font-bold text-gray-900 dark:text-white">Money per month, last 12 months</h2>
              <p className="text-xs text-gray-500">By the month the money was earned (as shown on your statements).</p>
              <div className="mt-3"><RoyaltiesChart months={s.months} /></div>
            </section>
          ) : (
            <section className={`${card} p-6 text-sm text-gray-700 dark:text-gray-300`}>
              <p className="font-bold text-gray-900 dark:text-white">Start with one statement</p>
              <ol className="mt-2 list-decimal pl-5 space-y-1">
                <li>Download your latest earnings CSV: DistroKid → Bank → See excruciating detail → Download; TuneCore → Money → Sales report; PRS or PPL → Statements.</li>
                <li>Import it below. We read the file, show you a preview, and convert it to pounds.</li>
              </ol>
            </section>
          )}

          {missing.length > 0 && (
            <section className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-5" aria-label="Money you may be missing">
              <h2 className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2"><AlertCircle className="w-5 h-5" aria-hidden="true" /> Money you may be missing</h2>
              <ul className="mt-3 space-y-3">
                {missing.map((m) => (
                  <li key={m.id} className="text-sm">
                    <p className="font-semibold text-amber-950 dark:text-amber-100">{m.title}</p>
                    <p className="text-amber-900 dark:text-amber-200/90">{m.detail} {m.href.startsWith("/") ? <Link href={m.href} className="font-bold underline">Fix this</Link> : <a href={m.href} target="_blank" rel="noopener noreferrer" className="font-bold underline">Find out more</a>}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[11px] text-amber-800 dark:text-amber-300/80">Based on the statements you&apos;ve imported. GRID isn&apos;t a collecting society; this is guidance, not legal or financial advice.</p>
            </section>
          )}

          {hasData && (
            <div className="grid md:grid-cols-2 gap-5">
              <List title="Top tracks" rows={s.topTracks} total={s.all} />
              <List title="Top stores and sources" rows={s.topSources} total={s.all} />
            </div>
          )}

          {s.byCategory.length > 0 && (
            <section className={`${card} p-5`}>
              <h2 className="font-bold text-gray-900 dark:text-white">All-time by type</h2>
              <dl className="mt-3 grid sm:grid-cols-3 gap-3 text-sm">
                {s.byCategory.map((c) => (
                  <div key={c.category}><dt className="text-gray-500">{CATEGORIES[c.category]}</dt><dd className="font-bold text-gray-900 dark:text-white tabular-nums">{gbp(c.amount)}</dd></div>
                ))}
              </dl>
            </section>
          )}

          <section className={`${card} p-5 space-y-4`} id="import">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Import a statement</h2>
              <p className="text-xs text-gray-500">{Number.isFinite(limit) ? `${statements.length} of ${limit} on your plan` : "Unlimited on your plan"}</p>
            </div>
            <ImportStatement canImport={canImport} limitNote={canImport ? null : `Your free plan includes ${limit} statement. Upgrade to import all your statements and see the full picture.`} />
          </section>

          {statements.length > 0 && (
            <section className={`${card} p-5`}>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Your statements</h2>
              <ul className="mt-3 divide-y divide-gray-100 dark:divide-zinc-800">
                {statements.map((st) => (
                  <li key={st.id} className="py-3 flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-gray-900 dark:text-white truncate">{isSource(st.source) ? SOURCES[st.source].name : st.source} · {st.filename ?? "Statement"}</span>
                      <span className="block text-xs text-gray-500">{monthYear(st.period_start)}{st.period_end && st.period_end !== st.period_start ? ` – ${monthYear(st.period_end)}` : ""} · {st.line_count.toLocaleString("en-GB")} lines{st.currencies.length ? ` · ${st.currencies.join(", ")}` : ""}</span>
                    </span>
                    <span className="text-sm font-bold text-gray-900 dark:text-white tabular-nums">{gbp(st.total_gbp)}</span>
                    <RemoveStatement id={st.id} name={st.filename ?? "this statement"} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="text-[11px] text-gray-500 text-center">Amounts are what your statements say, converted to pounds at the rates you confirmed. GRID doesn&apos;t collect or pay these royalties.</p>
        </main>
      </div>
    </div>
  );
}
