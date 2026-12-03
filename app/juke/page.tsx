import Link from "next/link";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { genreLabel, JUKE_GENRES, MOODS } from "@/lib/juke/core";
import { recommendations } from "@/lib/juke/server";
import JukeCard from "@/components/juke/JukeCard";
import { ResetFeedback, TasteEditor } from "@/components/juke/TasteEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "JUKE: For you | GRID" };

const TYPES = [{ id: "", label: "Everything" }, { id: "event", label: "Events" }, { id: "person", label: "People" }, { id: "listing", label: "Marketplace" }];

export default async function JukePage({ searchParams }: { searchParams: Promise<{ type?: string; mood?: string; genre?: string }> }) {
  const sp = await searchParams;
  const type = TYPES.find((t) => t.id === sp.type)?.id ?? "";
  const mood = MOODS.find((m) => m.id === sp.mood)?.id ?? "";
  const genre = JUKE_GENRES.find((g) => g.id === sp.genre)?.id ?? "";
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect("/login?redirect=/juke");
  const r = await recommendations(user.id, { type: type || null, mood: mood ? [mood] : [], genre: genre || null, limit: 30 });
  const href = (over: Record<string, string>) => { const p = new URLSearchParams({ ...(type ? { type } : {}), ...(mood ? { mood } : {}), ...(genre ? { genre } : {}), ...over }); for (const [k, v] of [...p]) if (!v) p.delete(k); const s = p.toString(); return s ? `/juke?${s}` : "/juke"; };
  const chip = (on: boolean) => `px-3 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap ${on ? "bg-emerald-600 text-white" : "bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-emerald-500"}`;
  const noTaste = r.taste.genres.length === 0;

  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-6 py-6 grid grid-cols-12 gap-6">
        <nav aria-label="Your library" className="col-span-12 lg:col-span-3 hidden lg:block"><Sidebar /></nav>
        <main className="col-span-12 lg:col-span-9 space-y-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5"><Sparkles className="w-4 h-4" aria-hidden="true" />JUKE</p>
            <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: "var(--font-antonio)" }}>For you</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400 max-w-2xl">Events, people and music gear picked for you. Every pick tells you why, and you stay in control: say more like this, not for me, or hide it.</p>
          </div>

          <section aria-labelledby="taste-h" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4">
            <h2 id="taste-h" className="text-sm font-bold text-gray-900 dark:text-white mb-2">Your taste</h2>
            <TasteEditor saved={r.savedGenres} fromProfile={r.profileGenres} />
          </section>

          <nav aria-label="Mood" className="flex gap-2 overflow-x-auto pb-1">
            <span className="self-center text-xs font-bold text-gray-500 mr-1">Mood</span>
            <Link href={href({ mood: "", genre: "" })} className={chip(!mood && !genre)}>Any</Link>
            {MOODS.map((m) => <Link key={m.id} href={href({ mood: mood === m.id ? "" : m.id, genre: "" })} aria-current={mood === m.id ? "page" : undefined} className={chip(mood === m.id)}>{m.label}</Link>)}
          </nav>
          <nav aria-label="Genre" className="flex gap-2 overflow-x-auto pb-1">
            <span className="self-center text-xs font-bold text-gray-500 mr-1">Genre</span>
            {JUKE_GENRES.map((g) => <Link key={g.id} href={href({ genre: genre === g.id ? "" : g.id, mood: "" })} aria-current={genre === g.id ? "page" : undefined} className={`${chip(genre === g.id)} !text-xs !py-1`}>{g.label}</Link>)}
          </nav>
          <nav aria-label="Type" className="flex gap-2">
            {TYPES.map((t) => <Link key={t.id || "all"} href={href({ type: t.id })} aria-current={type === t.id ? "page" : undefined} className={chip(type === t.id)}>{t.label}</Link>)}
          </nav>

          {noTaste && !mood && !genre && <p className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-900 p-3 text-sm text-emerald-900 dark:text-emerald-200">Tap a few genres above and JUKE gets much better. For now you&apos;re seeing what&apos;s new and popular.</p>}

          {r.items.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-10 text-center">
              <p className="font-bold text-gray-900 dark:text-white">Nothing to show {mood || genre ? `for ${mood ? MOODS.find((m) => m.id === mood)!.label.toLowerCase() : genreLabel(genre)}` : "yet"}</p>
              <p className="text-sm text-gray-500 mt-1">Try another mood or genre, or check back as more people join GRID.</p>
            </div>
          ) : (
            <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {r.items.map(({ item, reasons }) => (
                <JukeCard key={`${item.type}-${item.id}`} type={item.type} id={item.id} title={item.title} subtitle={item.subtitle} image={item.image} href={item.href} badge={item.badge}
                  genres={item.genres} genreLabels={item.genres.map(genreLabel)} sourceId={item.type === "person" ? null : item.sourceId} reasons={reasons} />
              ))}
            </ul>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500 pt-2">
            <p>How JUKE works: it scores what&apos;s on GRID against your genres, city, who you follow and your feedback. No ads pay to change your picks; promoted items are always labelled elsewhere on GRID.</p>
            <ResetFeedback count={r.feedbackCount} />
          </footer>
        </main>
      </div>
    </div>
  );
}
