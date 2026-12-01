import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth/require-admin";
import type { Question } from "@/lib/surveys/catalog";
import SurveyControls from "./SurveyControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Surveys | GRID admin" };

type Row = { answers: Record<string, unknown>; role: string | null; page: string | null; created_at: string };

function summarise(q: Question, rows: Row[]) {
  const vals = rows.map((r) => r.answers[q.id]).filter((v) => v !== undefined && v !== "");
  if (q.type === "single" || q.type === "multi") {
    const counts = new Map(q.options.map((o) => [o, 0]));
    for (const v of vals) for (const x of Array.isArray(v) ? v : [v]) if (counts.has(String(x))) counts.set(String(x), counts.get(String(x))! + 1);
    return { kind: "bars" as const, answered: vals.length, bars: [...counts.entries()].sort((a, b) => b[1] - a[1]) };
  }
  if (q.type === "scale") {
    const nums = vals.map(Number).filter((n) => Number.isFinite(n));
    const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
    // Net Promoter Score for 0–10 questions: % 9–10 minus % 0–6.
    const nps = q.min === 0 && q.max === 10 && nums.length ? Math.round(((nums.filter((n) => n >= 9).length - nums.filter((n) => n <= 6).length) / nums.length) * 100) : null;
    return { kind: "scale" as const, answered: nums.length, avg, nps };
  }
  return { kind: "text" as const, answered: vals.length, latest: rows.filter((r) => typeof r.answers[q.id] === "string" && String(r.answers[q.id]).trim()).slice(0, 15).map((r) => ({ text: String(r.answers[q.id]), role: r.role, at: r.created_at })) };
}

export default async function AdminSurveysPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/admin/surveys");
  if (!(await isAdmin(user.id))) redirect("/unauthorized");

  const admin = createAdminClient();
  const { data: surveys, error } = await admin.from("surveys").select("id, slug, title, questions, active, reward_days, created_at").order("created_at", { ascending: false });
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5";

  const blocks = await Promise.all(
    (surveys ?? []).map(async (s) => {
      const { data: rows, count } = await admin.from("survey_responses").select("answers, role, page, created_at", { count: "exact" }).eq("survey_id", s.id).order("created_at", { ascending: false }).limit(2000);
      const byRole = new Map<string, number>();
      for (const r of rows ?? []) byRole.set(r.role ?? "guest", (byRole.get(r.role ?? "guest") ?? 0) + 1);
      return { s, total: count ?? 0, rows: (rows ?? []) as Row[], byRole: [...byRole.entries()].sort((a, b) => b[1] - a[1]) };
    })
  );

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Surveys</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">Answers from the GRID Surveys card. Pause a survey to stop showing it, or download the answers.</p>
        </div>
        {error ? (
          <p className={`${card} text-gray-600 dark:text-gray-400`}>Surveys aren&apos;t set up yet. Run supabase/migrations/20261210000000_surveys.sql in the Supabase SQL Editor.</p>
        ) : blocks.length === 0 ? (
          <p className={`${card} text-gray-600 dark:text-gray-400`}>No surveys yet.</p>
        ) : (
          blocks.map(({ s, total, rows, byRole }) => (
            <section key={s.id} className={`${card} space-y-5`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white">{s.title}</h2>
                  <p className="text-sm text-gray-500">{total} {total === 1 ? "response" : "responses"} · {s.active ? "Showing on GRID" : "Paused"}{byRole.length ? ` · ${byRole.slice(0, 4).map(([r, n]) => `${r} ${n}`).join(", ")}` : ""}</p>
                </div>
                <SurveyControls id={s.id} active={s.active} rewardDays={s.reward_days} />
              </div>
              {(s.questions as Question[]).map((q) => {
                const sum = summarise(q, rows);
                return (
                  <div key={q.id} className="border-t border-gray-100 dark:border-zinc-800 pt-4">
                    <p className="font-semibold text-gray-900 dark:text-white">{q.label}</p>
                    <p className="text-xs text-gray-500">{sum.answered} answered</p>
                    {sum.kind === "bars" && (
                      <ul className="mt-3 space-y-2">
                        {sum.bars.map(([o, n]) => {
                          const pct = sum.answered ? Math.round((n / sum.answered) * 100) : 0;
                          return (
                            <li key={o} className="text-sm">
                              <div className="flex justify-between gap-3"><span className="text-gray-700 dark:text-gray-300">{o}</span><span className="tabular-nums text-gray-500">{n} · {pct}%</span></div>
                              <div className="mt-1 h-2 rounded-full bg-gray-100 dark:bg-zinc-800 overflow-hidden"><div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} /></div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {sum.kind === "scale" && (
                      <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">Average <b className="tabular-nums">{sum.avg.toFixed(1)}</b>{sum.nps !== null && <> · Net Promoter Score <b className="tabular-nums">{sum.nps}</b></>}</p>
                    )}
                    {sum.kind === "text" && (
                      <ul className="mt-3 space-y-2">
                        {sum.latest.length === 0 && <li className="text-sm text-gray-500">No written answers yet.</li>}
                        {sum.latest.map((t, i) => <li key={i} className="text-sm rounded-xl bg-gray-50 dark:bg-zinc-800 px-3 py-2 text-gray-800 dark:text-gray-200">{t.text}<span className="block text-xs text-gray-500 mt-1">{t.role ?? "guest"} · {new Date(t.at).toLocaleDateString("en-GB")}</span></li>)}
                      </ul>
                    )}
                  </div>
                );
              })}
            </section>
          ))
        )}
      </div>
    </div>
  );
}
