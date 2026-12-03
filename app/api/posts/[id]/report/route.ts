import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;
const REASONS = ["Spam or scam", "Harassment or hate", "Nudity or violence", "Stolen music or copyright", "Fake account", "Something else"];

// POST /api/posts/<id>/report { reason, details }  — sends the post to GRID's safety team.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Post not found." }, { status: 404 });
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to report." }, { status: 401 });
  if (!(await rateLimitShared(`post-report:${user.id}`, 10, 24 * 60 * 60 * 1000)).ok) return NextResponse.json({ error: "You've sent a lot of reports today. We'll review them soon." }, { status: 429 });

  const b = await req.json().catch(() => ({}));
  const reason = REASONS.includes(b.reason) ? b.reason : "Something else";
  const details = String(b.details ?? "").trim().slice(0, 500);
  const admin = createAdminClient();
  const { data: post } = await admin.from("posts").select("id, author_id, body").eq("id", id).maybeSingle();
  if (!post) return NextResponse.json({ error: "Post not found." }, { status: 404 });
  if (post.author_id === user.id) return NextResponse.json({ error: "You can't report your own post." }, { status: 400 });

  // Goes to Admin → Reports. Until that table exists, fall back to Contact messages (as before).
  const MAP: Record<string, string> = { "Spam or scam": "spam", "Harassment or hate": "harassment", "Nudity or violence": "nudity", "Stolen music or copyright": "copyright", "Fake account": "impersonation", "Something else": "other" };
  const queued = await admin.from("content_reports").insert({ reporter_id: user.id, target_type: "post", target_id: post.id, target_owner_id: post.author_id, reason: MAP[reason] ?? "other", details: details || null, status: "open" });
  if (!queued.error || /duplicate|unique/i.test(queued.error.message)) return NextResponse.json({ ok: true });

  const { error } = await admin.from("contact_messages").insert({
    name: "Post report",
    email: user.email ?? "unknown@grid.invalid",
    topic: "safety",
    message: `Reported post /post/${post.id} (author ${post.author_id}).\nReason: ${reason}${details ? `\nDetails: ${details}` : ""}\n\nPost: ${String(post.body ?? "(media only)").slice(0, 1000)}`,
    user_id: user.id,
  });
  if (error) {
    console.error("[post report]", error.message);
    return NextResponse.json({ error: "Couldn't send the report. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
