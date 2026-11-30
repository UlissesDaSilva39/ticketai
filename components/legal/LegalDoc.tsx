import Link from "next/link";

export const LEGAL_UPDATED = "28 November 2026";
export const COMPANY = "GRID Music Ltd";

const DOCS = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/cookies", label: "Cookie Policy" },
  { href: "/refund-policy", label: "Refund Policy" },
];

/** Shared layout for GRID's legal pages: contents, readable type, links between policies. */
export default function LegalDoc({ title, intro, current, sections }: { title: string; intro: string; current: string; sections: { id: string; title: string; body: React.ReactNode }[] }) {
  return (
    <main className="bg-gray-50 dark:bg-zinc-950 min-h-screen py-10 sm:py-16 px-4">
      <div className="max-w-5xl mx-auto grid gap-8 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Legal documents" className="lg:sticky lg:top-24 h-fit">
          <ul className="flex lg:flex-col gap-2 flex-wrap">
            {DOCS.map((d) => (
              <li key={d.href}>
                <Link href={d.href} aria-current={d.href === current ? "page" : undefined} className={`block px-4 py-2 rounded-full lg:rounded-xl text-sm font-semibold ${d.href === current ? "bg-emerald-600 text-white" : "text-gray-700 dark:text-gray-300 hover:bg-emerald-50 dark:hover:bg-zinc-800"}`}>
                  {d.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="hidden lg:block text-xs font-bold uppercase tracking-wide text-gray-500 mt-6 mb-2 px-1">On this page</p>
          <ol className="hidden lg:block space-y-1.5 text-sm px-1">
            {sections.map((s, i) => (
              <li key={s.id}><a href={`#${s.id}`} className="text-gray-600 dark:text-gray-400 hover:text-emerald-700 dark:hover:text-emerald-400">{i + 1}. {s.title}</a></li>
            ))}
          </ol>
        </nav>
        <article className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 sm:p-10">
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white">{title}</h1>
          <p className="text-sm text-gray-500 mt-2">Last updated: {LEGAL_UPDATED}</p>
          <p className="text-gray-700 dark:text-gray-300 mt-4 leading-7">{intro}</p>
          <div className="mt-8 space-y-8 text-gray-700 dark:text-gray-300 leading-7 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-gray-900 dark:[&_h2]:text-white [&_h2]:mb-3 [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-3 [&_li]:my-1 [&_a]:text-emerald-700 dark:[&_a]:text-emerald-400 [&_a]:underline [&_table]:w-full [&_table]:text-sm [&_th]:text-left [&_th]:p-2 [&_th]:bg-gray-50 dark:[&_th]:bg-zinc-800 [&_td]:p-2 [&_td]:border-t [&_td]:border-gray-100 dark:[&_td]:border-zinc-800 [&_td]:align-top">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} className="scroll-mt-24">
                <h2>{i + 1}. {s.title}</h2>
                {s.body}
              </section>
            ))}
          </div>
          <p className="mt-10 pt-6 border-t border-gray-100 dark:border-zinc-800 text-sm text-gray-500">
            Questions about this policy? <Link href="/contact" className="text-emerald-700 dark:text-emerald-400 underline">Contact us</Link> and choose &ldquo;Copyright, privacy or legal request&rdquo;.
          </p>
        </article>
      </div>
    </main>
  );
}
