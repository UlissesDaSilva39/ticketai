import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { displayName } from "@/lib/display";

export const dynamic = "force-dynamic";

type Face = { id: string; name: string; avatar: string | null; username: string | null };

/** Small photo stacks for the sidebar card: who I followed lately, my newest followers. */
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const admin = createAdminClient();
  const hidden = new Set(await hiddenUserIds(user.id));
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();

  const [followingRes, followersRes, newRes] = await Promise.all([
    admin.from("follows").select("target_id").eq("follower_id", user.id).eq("target_type", "user")
      .order("created_at", { ascending: false }).limit(12),
    admin.from("follows").select("follower_id").eq("target_id", user.id).eq("target_type", "user")
      .order("created_at", { ascending: false }).limit(12),
    admin.from("follows").select("follower_id").eq("target_id", user.id).eq("target_type", "user")
      .gte("created_at", weekAgo).limit(1000),
  ]);

  const pick = (ids: string[]) => [...new Set(ids)].filter((id) => id !== user.id && !hidden.has(id)).slice(0, 3);
  const followingIds = pick((followingRes.data ?? []).map((r) => r.target_id as string));
  const followerIds = pick((followersRes.data ?? []).map((r) => r.follower_id as string));
  const newFollowers = new Set((newRes.data ?? []).map((r) => r.follower_id as string).filter((id) => !hidden.has(id))).size;

  const all = [...new Set([...followingIds, ...followerIds])];
  const byId = new Map<string, Face>();
  if (all.length) {
    const { data } = await admin.from("profiles").select("id, full_name, username, avatar_url").in("id", all);
    for (const p of data ?? []) {
      byId.set(p.id as string, { id: p.id as string, name: displayName(p), avatar: (p.avatar_url as string) || null, username: (p.username as string) || null });
    }
  }
  const faces = (ids: string[]) => ids.map((id) => byId.get(id)).filter((f): f is Face => !!f);

  return NextResponse.json(
    { following: faces(followingIds), followers: faces(followerIds), newFollowers },
    { headers: { "Cache-Control": "private, max-age=60" } },
  );
}
