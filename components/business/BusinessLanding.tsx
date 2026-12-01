// Shared GRID-branded layout for the "For business" landing pages
// (For promoters, For venues): green hero, white cards, emerald accents.
import Link from "next/link";
import { ArrowRight, Check, Minus, type LucideIcon } from "lucide-react";

export type Landing = {
  eyebrow: string;
  EyebrowIcon: LucideIcon;
  title: [string, string];
  intro: string;
  primary: { href: string; label: string };
  note: string;
  stats: { value: string; label: string }[];
  benefits: { Icon: LucideIcon; title: string; text: string }[];
  compare: { heading: string; columns: string[]; rows: string[][] };
  steps: { title: string; text: string }[];
  extras?: { heading: string; intro: string; items: { Icon: LucideIcon; title: string; price: string; text: string }[] };
  cta: { title: string; text: string; href: string; label: string };
};

const yes = (v: string) => /^(yes|£0|none|you earn it|3 days)$/i.test(v);
const no = (v: string) => /^no$/i.test(v);

function Cell({ v, grid }: { v: string; grid?: boolean }) {
  if (no(v)) return <span className="inline-flex items-center gap-1 text-gray-400"><Minus className="w-4 h-4" aria-hidden="true" /> No</span>;
  if (grid && yes(v)) return <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400"><Check className="w-4 h-4" aria-hidden="true" /> {v}</span>;
  return <span className={grid ? "font-bold text-emerald-700 dark:text-emerald-400" : ""}>{v}</span>;
}

export default function BusinessLanding({ d }: { d: Landing }) {
  const gridCol = d.compare.columns.length - 1;
  return (
    <main className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-8 sm:space-y-10">
        {/* Hero */}
        <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6 sm:p-12">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200 inline-flex items-center gap-1.5">
            <d.EyebrowIcon className="w-4 h-4" aria-hidden="true" /> {d.eyebrow}
          </p>
          <h1 className="text-4xl sm:text-6xl font-bold mt-3 leading-tight max-w-3xl">
            {d.title[0]}
            <br />
            <span className="text-emerald-300">{d.title[1]}</span>
          </h1>
          <p className="text-emerald-50/90 mt-4 text-lg max-w-2xl">{d.intro}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={d.primary.href} className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50">
              {d.primary.label} <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <a href="#compare" className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold border border-white/60 hover:bg-white/10">
              See the comparison
            </a>
          </div>
          <p className="mt-4 text-sm text-emerald-100/80">{d.note}</p>
          <dl className="mt-8 grid grid-cols-3 gap-3 max-w-xl">
            {d.stats.map((s) => (
              <div key={s.label} className="rounded-xl bg-white/10 p-3">
                <dt className="text-xs text-emerald-100/80">{s.label}</dt>
                <dd className="text-xl sm:text-2xl font-bold">{s.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Benefits */}
        <section aria-label="Why GRID" className="grid gap-4 md:grid-cols-3">
          {d.benefits.map(({ Icon, title, text }) => (
            <div key={title} className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 shadow-sm">
              <span className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Icon className="w-6 h-6" /></span>
              <h2 className="mt-4 text-lg font-bold text-gray-900 dark:text-white">{title}</h2>
              <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400">{text}</p>
            </div>
          ))}
        </section>

        {/* Comparison */}
        <section id="compare" aria-labelledby="cmp-h" className="scroll-mt-20 bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 sm:p-8 shadow-sm">
          <h2 id="cmp-h" className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">{d.compare.heading}</h2>
          <div className="mt-6 overflow-x-auto -mx-5 sm:mx-0 px-5 sm:px-0">
            <table className="w-full min-w-[480px] text-sm sm:text-base">
              <thead>
                <tr className="text-left">
                  {d.compare.columns.map((c, i) => (
                    <th key={c || "feature"} scope="col" className={`py-3 px-3 font-semibold ${i === gridCol ? "bg-emerald-600 text-white rounded-t-xl text-center" : i === 0 ? "text-gray-500 sr-only sm:not-sr-only" : "text-gray-700 dark:text-gray-300 text-center"}`}>
                      {c || "Feature"}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.compare.rows.map((row, r) => (
                  <tr key={row[0]} className="border-t border-gray-100 dark:border-zinc-800">
                    {row.map((v, i) =>
                      i === 0 ? (
                        <th key={i} scope="row" className="py-3 px-3 text-left font-medium text-gray-700 dark:text-gray-300">{v}</th>
                      ) : (
                        <td key={i} className={`py-3 px-3 text-center text-gray-700 dark:text-gray-300 ${i === gridCol ? `bg-emerald-50 dark:bg-emerald-900/20 ${r === d.compare.rows.length - 1 ? "rounded-b-xl" : ""}` : ""}`}>
                          <Cell v={v} grid={i === gridCol} />
                        </td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* How it works */}
        <section aria-labelledby="how-h">
          <h2 id="how-h" className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-4">How it works</h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {d.steps.map((s, i) => (
              <li key={s.title} className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 shadow-sm">
                <span className="w-9 h-9 rounded-full bg-emerald-600 text-white grid place-items-center font-bold" aria-hidden="true">{i + 1}</span>
                <h3 className="mt-3 font-bold text-gray-900 dark:text-white">{s.title}</h3>
                <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Optional extras */}
        {d.extras && (
          <section aria-labelledby="extras-h">
            <h2 id="extras-h" className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">{d.extras.heading}</h2>
            <p className="mt-1 text-gray-600 dark:text-gray-400">{d.extras.intro}</p>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {d.extras.items.map(({ Icon, title, price, text }) => (
                <li key={title} className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 shadow-sm">
                  <Icon className="w-6 h-6 text-emerald-600" aria-hidden="true" />
                  <h3 className="mt-3 font-bold text-gray-900 dark:text-white">{title}</h3>
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 mt-0.5">{price}</p>
                  <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{text}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Final call to action */}
        <section className="rounded-2xl bg-zinc-900 text-white p-8 sm:p-12 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold">{d.cta.title}</h2>
          <p className="mt-3 text-white/75">{d.cta.text}</p>
          <Link href={d.cta.href} className="mt-6 inline-flex items-center gap-2 px-7 py-3 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700">
            {d.cta.label} <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <p className="mt-6 text-sm text-white/60">
            Questions? <a href="mailto:hello@grid.app" className="underline hover:text-white">hello@GRID.app</a>
          </p>
        </section>
      </div>
    </main>
  );
}
