import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { dbFailure } from "@/lib/security/api-error";
import { cleanRepostComment } from "@/lib/posts/reposts";
import { repost, undoRepost, type RepostResult } from "@/lib/posts/reposts-server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

function reply(r: RepostResult, where: string) {
  if (r.ok) return NextResponse.json({ reposted: r.reposted, count: r.count });
  if (r.db) {
    const f = dbFailure(r.db, where, r.error);
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
  return NextResponse.json({ error: r.error }, { status: r.status });
}

async function viewer() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

// POST /api/posts/<id>/repost { comment?: string } — share a public post with your followers.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Post not found." }, { status: 404 });
  const user = await viewer();
  if (!user) return NextResponse.json({ error: "Please log in to repost." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const c = cleanRepostComment(b?.comment);
  if ("error" in c) return NextResponse.json({ error: c.error }, { status: 400 });
  return reply(await repost(user.id, id, c.comment), "repost");
}

// DELETE /api/posts/<id>/repost — undo your repost.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Post not found." }, { status: 404 });
  const user = await viewer();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  return reply(await undoRepost(user.id, id), "undo repost");
}
