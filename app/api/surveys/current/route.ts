import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { surveyAllowedOn, type Survey } from "@/lib/surveys/catalog";

export const dynamic = "force-dynamic";

// GET /api/surveys/current?path=/home → the survey to show on this page, or { survey: null }.
export async function GET(req: NextRequest) {
  const path = (req.nextUrl.searchParams.get("path") ?? "").slice(0, 200);
  if (!surveyAllowedOn(path)) return NextResponse.json({ survey: null });

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = createAdminClient();
  const { data: surveys, error } = await admin.from("surveys").select("id, slug, title, intro, questions, reward_days, audience").eq("active", true).order("created_at", { ascending: false }).limit(5);
  if (error || !surveys?.length) return NextResponse.json({ survey: null });

  let role: string | null = null;
  if (user) {
    const { data: p } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
    role = p?.role ?? null;
  }
  // The newest active survey meant for this person's role (empty audience = everyone).
  const pick = surveys.find((s) => !s.audience?.length || (role && s.audience.includes(role)));
  if (!pick) return NextResponse.json({ survey: null });

  if (user) {
    const { data: done } = await admin.from("survey_responses").select("id").eq("survey_id", pick.id).eq("user_id", user.id).maybeSingle();
    if (done) return NextResponse.json({ survey: null });
  }
  const survey: Survey = { id: pick.id, slug: pick.slug, title: pick.title, intro: pick.intro, questions: pick.questions, reward_days: user ? pick.reward_days : 0 };
  return NextResponse.json({ survey, signedIn: !!user }, { headers: { "Cache-Control": "no-store" } });
}
