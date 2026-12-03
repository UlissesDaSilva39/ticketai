import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { JUKE_GENRES } from "@/lib/juke/core";

export const dynamic = "force-dynamic";
const TYPES = ["event", "person", "listing"], ACTIONS = ["hide", "not_for_me", "more_like_this"];

async function me() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  return user;
}

// POST /api/juke/feedback { type, id, action, genres, sourceId } : Hide / Not for me / More like this.
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!(await rateLimitShared(`juke:${user.id}`, 300, 60 * 60 * 1000)).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (!TYPES.includes(b.type) || !ACTIONS.includes(b.action) || typeof b.id !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(b.id)) return NextResponse.json({ error: "Invalid." }, { status: 400 });
  const genres = Array.isArray(b.genres) ? b.genres.filter((g: unknown) => JUKE_GENRES.some((x) => x.id === g)).slice(0, 6) : [];
  const source_id = typeof b.sourceId === "string" && /^[0-9a-f-]{36}$/i.test(b.sourceId) ? b.sourceId : null;
  const { error } = await createAdminClient().from("juke_feedback").upsert({ user_id: user.id, item_type: b.type, item_id: b.id, action: b.action, genres, source_id, created_at: new Date().toISOString() }, { onConflict: "user_id,item_type,item_id" });
  if (error) return NextResponse.json({ error: "JUKE isn't switched on yet." }, { status: 503 });
  return NextResponse.json({ ok: true });
}

// DELETE /api/juke/feedback : forget everything I told JUKE (undo all hides and "not for me").
// DELETE /api/juke/feedback?type=event&id=… : undo one.
export async function DELETE(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const type = req.nextUrl.searchParams.get("type"), id = req.nextUrl.searchParams.get("id");
  let q = createAdminClient().from("juke_feedback").delete().eq("user_id", user.id);
  if (type && id) {
    if (!TYPES.includes(type) || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) return NextResponse.json({ error: "Invalid." }, { status: 400 });
    q = q.eq("item_type", type).eq("item_id", id);
  }
  const { error } = await q;
  if (error) return NextResponse.json({ error: "Couldn't reset." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
