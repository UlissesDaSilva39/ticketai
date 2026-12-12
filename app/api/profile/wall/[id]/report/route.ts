import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { REPORT_REASONS } from "@/lib/reports/catalog";
import { WALL_AUTO_HIDE, isUuid } from "@/lib/profile/space-core";

// POST /api/profile/wall/:id/report { reason, details? } : report a wall post to the GRID team.
// After several different people report it, it's hidden until the team checks it.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to report." }, { status: 401 });
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rl = await rateLimitShared(`reports:${user.id}`, 20, 24 * 60 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "You've sent a lot of reports today. Please try again tomorrow." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const reason = REPORT_REASONS.find((r) => r.id === b.reason)?.id;
  if (!reason) return NextResponse.json({ error: "Pick a reason." }, { status: 400 });
  const details = typeof b.details === "string" ? b.details.trim().slice(0, 1000) || null : null;
  const admin = createAdminClient();
  const { data: w } = await admin.from("profile_wall").select("id, author_id, removed_at").eq("id", id).maybeSingle();
  if (!w || w.removed_at) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (w.author_id === user.id) return NextResponse.json({ error: "You can't report your own post. You can remove it instead." }, { status: 400 });
  const { error } = await admin.from("content_reports").insert({ reporter_id: user.id, target_type: "wall", target_id: id, target_owner_id: w.author_id, reason, details, status: "open" });
  if (error && !/duplicate|unique/i.test(error.message)) return NextResponse.json({ error: "Reporting wall posts isn't switched on yet." }, { status: 503 });
  const { data: open } = await admin.from("content_reports").select("reporter_id").eq("target_type", "wall").eq("target_id", id).eq("status", "open");
  if (new Set((open ?? []).map((r) => r.reporter_id)).size >= WALL_AUTO_HIDE) {
    await admin.from("profile_wall").update({ removed_at: new Date().toISOString(), removed_by: null }).eq("id", id);
  }
  return NextResponse.json({ ok: true });
}
