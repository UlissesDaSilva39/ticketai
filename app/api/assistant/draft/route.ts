import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlement } from "@/lib/entitlements/server";
import { aiEnabled } from "@/lib/support/claude";
import { cleanInput, findTask, isAssistant } from "@/lib/assistants/tasks";
import { draft } from "@/lib/assistants/claude";
import { musicRoleLabels } from "@/lib/music-roles";
import { usedToday } from "@/lib/assistants/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;


// POST /api/assistant/draft { assistant, task, input } : one AI draft (counts towards the daily allowance).
export async function POST(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!aiEnabled()) return NextResponse.json({ error: "The AI assistants are being switched on. Please try again soon." }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  if (!isAssistant(b.assistant)) return NextResponse.json({ error: "Pick an assistant." }, { status: 400 });
  const task = findTask(b.assistant, b.task);
  if (!task) return NextResponse.json({ error: "Pick a task." }, { status: 400 });
  const c = cleanInput(task, b.input ?? {});
  if ("error" in c) return NextResponse.json({ error: c.error }, { status: 400 });

  const allowance = Number(await entitlement(user.id, "ai_drafts_per_day"));
  const used = await usedToday(user.id);
  if (used >= allowance) return NextResponse.json({ error: `You've used your ${allowance} drafts for today. They reset at midnight${allowance < 40 ? ", or upgrade to GRID Pro for 40 a day" : ""}.`, upgrade: allowance < 40 ? "/pro" : null }, { status: 402 });

  const admin = createAdminClient();
  // Reserve the slot first so two quick clicks can't go over the limit.
  const { data: run, error } = await admin.from("assistant_runs").insert({ user_id: user.id, assistant: b.assistant, task: task.id, input: c.input }).select("id").single();
  if (error || !run) return NextResponse.json({ error: "The assistants aren't switched on yet." }, { status: 503 });

  const [{ data: p }, { data: roles }, { data: events }] = await Promise.all([
    admin.from("profiles").select("full_name, username, headline, bio, genre, city, role, spotify, youtube, soundcloud, instagram, website").eq("id", user.id).maybeSingle(),
    admin.from("profiles").select("music_roles").eq("id", user.id).maybeSingle(),
    admin.from("events").select("title, start_date, venue_name, venue_city").eq("organizer_id", user.id).eq("status", "published").gte("start_date", new Date().toISOString()).order("start_date").limit(3),
  ]);
  const profile = {
    name: p?.full_name && !p.full_name.includes("@") ? p.full_name : p?.username, headline: p?.headline, bio: p?.bio, genre: p?.genre, city: p?.city,
    roles: musicRoleLabels((roles as { music_roles?: string[] } | null)?.music_roles).map((r) => r.label), links: [p?.spotify, p?.youtube, p?.soundcloud, p?.instagram, p?.website].filter(Boolean),
    upcoming_events: (events ?? []).map((e) => `${e.title}, ${e.venue_name ?? ""} ${e.venue_city ?? ""}, ${String(e.start_date).slice(0, 10)}`),
  };
  try {
    const out = await draft(b.assistant, task, c.input, profile);
    if (!out) return NextResponse.json({ error: "The assistant couldn't write that one. Try rewording it." }, { status: 422 });
    await admin.from("assistant_runs").update({ output: out }).eq("id", run.id);
    return NextResponse.json({ runId: run.id, ...out, left: Math.max(0, allowance - used - 1), allowance });
  } catch (e) {
    console.error("[assistant]", e);
    return NextResponse.json({ error: "The assistant is busy. Please try again in a minute." }, { status: 503 });
  }
}
