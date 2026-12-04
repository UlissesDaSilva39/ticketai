import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { blockBetween } from "@/lib/privacy/blocks";
import { pollResults } from "@/lib/posts/kinds";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/posts/<id>/vote { option } : vote in a poll (or change your vote while it's open).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Log in to vote." }, { status: 401 });
  if (!(await rateLimitShared(`poll-vote:${user.id}`, 60, 10 * 60 * 1000)).ok) return NextResponse.json({ error: "Too many votes. Wait a moment." }, { status: 429 });
  const { option } = await req.json().catch(() => ({}));
  const idx = Number(option);
  if (!Number.isInteger(idx) || idx < 0 || idx > 3) return NextResponse.json({ error: "Pick an option." }, { status: 400 });
  const admin = createAdminClient();
  const { data: post } = await admin.from("posts").select("id, author_id, poll_options, poll_closes_at").eq("id", id).maybeSingle();
  if (!post?.poll_options) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (await blockBetween(user.id, post.author_id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (post.poll_closes_at && Date.parse(post.poll_closes_at) <= Date.now()) return NextResponse.json({ error: "This poll has closed." }, { status: 409 });
  if (idx >= post.poll_options.length) return NextResponse.json({ error: "Pick an option." }, { status: 400 });
  const { error } = await admin.from("post_poll_votes").upsert({ post_id: id, user_id: user.id, option_idx: idx }, { onConflict: "post_id,user_id" });
  if (error) return NextResponse.json({ error: /POLL_CLOSED/.test(error.message) ? "This poll has closed." : "Couldn't save your vote. Try again." }, { status: /POLL_CLOSED/.test(error.message) ? 409 : 500 });
  const { data: votes } = await admin.from("post_poll_votes").select("option_idx").eq("post_id", id).limit(50000);
  return NextResponse.json({ ...pollResults(post.poll_options, (votes ?? []).map((v) => v.option_idx as number)), mine: idx });
}
