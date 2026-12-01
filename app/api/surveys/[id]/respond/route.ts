import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { clientIp } from "@/lib/rate-limit";
import { grantPro } from "@/lib/pro";
import { cleanAnswers, validateAnswers, type Answers, type Question } from "@/lib/surveys/catalog";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

// POST /api/surveys/<id>/respond { answers, page }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Survey not found." }, { status: 404 });
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const who = user?.id ?? `ip:${clientIp(req.headers)}`;
  if (!(await rateLimitShared(`survey:${who}`, 5, 60 * 60 * 1000)).ok) return NextResponse.json({ error: "Too many answers sent. Please try again later." }, { status: 429 });

  const admin = createAdminClient();
  const { data: survey } = await admin.from("surveys").select("id, questions, active, reward_days").eq("id", id).maybeSingle();
  if (!survey || !survey.active) return NextResponse.json({ error: "This survey has closed. Thank you!" }, { status: 410 });

  const b = await req.json().catch(() => ({}));
  const questions = survey.questions as Question[];
  const answers = cleanAnswers(questions, (b.answers ?? {}) as Answers);
  const problem = validateAnswers(questions, answers);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  let role: string | null = null;
  if (user) {
    const { data: p } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
    role = p?.role ?? null;
  }
  const page = typeof b.page === "string" ? b.page.slice(0, 200) : null;
  const { error } = await admin.from("survey_responses").insert({ survey_id: id, user_id: user?.id ?? null, answers, page, role });
  if (error) {
    if (error.code === "23505") return NextResponse.json({ ok: true, already: true });
    console.error("[survey respond]", error.message);
    return NextResponse.json({ error: "Couldn't save your answers. Please try again." }, { status: 500 });
  }

  // Optional thank-you: free Pro days for members (set per survey in Admin).
  let rewarded = 0;
  if (user && survey.reward_days > 0) {
    const ok = await grantPro(user.id, "admin", survey.reward_days, `Survey reward (${id})`).catch(() => false);
    if (ok) rewarded = survey.reward_days;
  }
  return NextResponse.json({ ok: true, rewarded });
}
