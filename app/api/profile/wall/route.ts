import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { blockBetween } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { displayName } from "@/lib/display";
import { cleanWall, isUuid } from "@/lib/profile/space-core";

// POST /api/profile/wall { ownerId, body } : leave a message on someone's Wall.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Log in to write on walls." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (!isUuid(b.ownerId)) return NextResponse.json({ error: "That wall doesn't exist." }, { status: 400 });
  const msg = cleanWall(b.body);
  if (!msg.ok) return NextResponse.json({ error: msg.error }, { status: 400 });
  const rl = await rateLimitShared(`wall:${user.id}`, 15, 60 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "You've written a lot of wall posts. Try again in a while." }, { status: 429 });

  const admin = createAdminClient();
  const [{ data: owner }, { data: space }, block] = await Promise.all([
    admin.from("profiles").select("id, username, is_public").eq("id", b.ownerId).maybeSingle(),
    admin.from("profile_space").select("wall_on").eq("user_id", b.ownerId).maybeSingle(),
    user.id === b.ownerId ? Promise.resolve(null) : blockBetween(user.id, b.ownerId),
  ]);
  if (!owner || (owner.is_public === false && owner.id !== user.id)) return NextResponse.json({ error: "That wall doesn't exist." }, { status: 404 });
  if (block) return NextResponse.json({ error: "You can't write on this wall." }, { status: 403 });
  if (space && space.wall_on === false) return NextResponse.json({ error: "This wall is switched off." }, { status: 403 });

  const row = { id: randomUUID(), owner_id: b.ownerId, author_id: user.id, body: msg.value, created_at: new Date().toISOString(), removed_at: null, removed_by: null };
  const { error } = await admin.from("profile_wall").insert(row);
  if (error) return NextResponse.json({ error: "Walls are being set up. Try again soon." }, { status: 503 });
  if (user.id !== b.ownerId) {
    const { data: me } = await admin.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle();
    await notifyServer({ userId: b.ownerId, type: "wall", title: `${displayName(me ?? undefined)} wrote on your wall`, body: msg.value.slice(0, 120), href: `/u/${owner.username}#wall` }).catch(() => null);
  }
  return NextResponse.json({ ok: true, id: row.id });
}
