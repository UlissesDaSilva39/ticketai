import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const ACTIONS = ["post", "message", "profile", "copy", "email_app", "boost_review"];

// POST /api/assistant/actions { runId, action, target } : records what the member chose to do with a draft.
export async function POST(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (!ACTIONS.includes(b.action)) return NextResponse.json({ error: "Invalid." }, { status: 400 });
  const admin = createAdminClient();
  let runId: string | null = typeof b.runId === "string" && /^[0-9a-f-]{36}$/i.test(b.runId) ? b.runId : null;
  if (runId) {
    const { data: r } = await admin.from("assistant_runs").select("user_id").eq("id", runId).maybeSingle();
    if (r?.user_id !== user.id) runId = null;
  }
  await admin.from("assistant_actions").insert({ run_id: runId, user_id: user.id, action: b.action, target: typeof b.target === "string" ? b.target.slice(0, 200) : null });
  return NextResponse.json({ ok: true });
}
