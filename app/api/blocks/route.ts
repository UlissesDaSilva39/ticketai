import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { UUID } from "@/lib/privacy/blocks";

export const dynamic = "force-dynamic";

async function me() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

// GET /api/blocks: the accounts you've blocked.
export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const admin = createAdminClient();
  const { data, error } = await admin.from("user_blocks").select("blocked_id, created_at").eq("blocker_id", user.id).order("created_at", { ascending: false }).limit(1000);
  if (error) return NextResponse.json({ error: "Blocking isn't switched on yet." }, { status: 503 });
  const ids = (data ?? []).map((r) => r.blocked_id as string);
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username, avatar_url").in("id", ids) : { data: [] };
  const byId = new Map((people ?? []).map((p) => [p.id as string, p]));
  return NextResponse.json({
    blocked: (data ?? []).map((r) => {
      const p = byId.get(r.blocked_id as string);
      const name = p?.full_name && !String(p.full_name).includes("@") ? p.full_name : p?.username ?? "GRID member";
      return { id: r.blocked_id, name, username: p?.username ?? null, avatar: p?.avatar_url ?? null, since: r.created_at };
    }),
  });
}

// POST /api/blocks { userId }: block someone. Also removes any connection or
// follow between you, so nothing is left linking the two accounts.
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const rl = await rateLimitShared(`blocks:${user.id}`, 30, 60 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "Too many changes. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const other = typeof b.userId === "string" ? b.userId : "";
  if (!UUID.test(other)) return NextResponse.json({ error: "Pick an account to block." }, { status: 400 });
  if (other === user.id) return NextResponse.json({ error: "You can't block yourself." }, { status: 400 });
  const admin = createAdminClient();
  const { data: exists } = await admin.from("profiles").select("id").eq("id", other).maybeSingle();
  if (!exists) return NextResponse.json({ error: "That account doesn't exist." }, { status: 404 });
  const { error } = await admin.from("user_blocks").upsert({ blocker_id: user.id, blocked_id: other }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "Blocking isn't switched on yet." }, { status: 503 });
  await Promise.all([
    admin.from("friendships").delete().or(`and(user_id.eq.${user.id},friend_id.eq.${other}),and(user_id.eq.${other},friend_id.eq.${user.id})`),
    admin.from("follows").delete().or(`and(follower_id.eq.${user.id},target_id.eq.${other}),and(follower_id.eq.${other},target_id.eq.${user.id})`),
  ]).catch((e) => console.error("[blocks] unlink", e));
  return NextResponse.json({ blocked: true });
}
