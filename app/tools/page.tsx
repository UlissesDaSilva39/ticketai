import Link from "next/link";
import type { Metadata } from "next";
import { TOOL_GROUPS } from "@/lib/nav/tools";

export const metadata: Metadata = { title: "All tools | GRID", description: "Every GRID tool in one place." };

// Every GRID tool in one place, grouped (same list as the More menu).
export default function ToolsPage() {
  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">All GRID tools</h1>
          <p className="mt-1 text-gray-600 dark:text-gray-400">Everything you can do on GRID, in one place.</p>
        </div>
        {TOOL_GROUPS.map((g) => (
          <section key={g.id} aria-labelledby={`tools-${g.id}`}>
            <h2 id={`tools-${g.id}`} className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-3">{g.title}</h2>
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {g.tools.map((t) => (
                <li key={t.path}>
                  <Link href={t.path} className="block h-full rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 hover:border-emerald-500 transition-colors">
                    <p className="font-bold text-gray-900 dark:text-white">{t.name}</p>
                    <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t.blurb}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
