import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isOpen, scoreOpportunity, type Opportunity } from "@/lib/matching";
import { hiddenUserIds } from "@/lib/privacy/blocks";

export const dynamic = "force-dynamic";

// GET /api/matches            -> open opportunities ranked for the logged-in user
// GET /api/matches?category=collab&limit=3 -> newest open ones in a category (Open Collabs)
export async function GET(req: Request) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ matches: [], profile: null });

  const url = new URL(req.url);
  const category = url.searchParams.get("category");
  // Optional search (Jobs page): keyword, city, remote only.
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 80);
  const city = (url.searchParams.get("city") ?? "").trim().toLowerCase().slice(0, 60);
  const remoteOnly = url.searchParams.get("remote") === "1";
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "6", 10) || 6, 1), 20);

  const [{ data: me }, { data: rows, error }] = await Promise.all([
    supabase.from("profiles").select("role, city, genre").eq("id", user.id).maybeSingle(),
    (() => {
      let q = supabase
        .from("opportunities")
        .select("id, title, org, category, location, remote, compensation, description, deadline, created_by, created_at")
        .order("created_at", { ascending: false })
        .limit(100);
      if (category) q = q.eq("category", category);
      return q;
    })(),
  ]);
  if (error) return NextResponse.json({ error: "Could not load opportunities" }, { status: 500 });

  const profile = { role: me?.role ?? null, city: me?.city ?? null, genre: me?.genre ?? null };
  const now = Date.now();
  const hidden = new Set(await hiddenUserIds(user.id));
  const has = (v: unknown, needle: string) => String(v ?? "").toLowerCase().includes(needle);
  const open = ((rows ?? []) as Opportunity[]).filter((o) =>
    isOpen(o, now) && o.created_by !== user.id && !(o.created_by && hidden.has(o.created_by)) &&
    (!q || [o.title, o.org, o.category, o.description].some((v) => has(v, q))) &&
    (!city || has(o.location, city)) &&
    (!remoteOnly || o.remote === true));

  // "From your network": the poster is someone you follow or are connected to.
  const [{ data: myFollows }, { data: myFriends }] = await Promise.all([
    supabase.from("follows").select("target_id").eq("follower_id", user.id).eq("target_type", "user").limit(2000),
    supabase.from("friendships").select("user_id, friend_id").eq("status", "accepted").or(`user_id.eq.${user.id},friend_id.eq.${user.id}`).limit(2000),
  ]);
  const network = new Set<string>([...(myFollows ?? []).map((f) => f.target_id as string), ...(myFriends ?? []).map((f) => (f.user_id === user.id ? f.friend_id : f.user_id) as string)]);

  // Premium perk: listings from Premium members get priority placement.
  const posterIds = [...new Set(open.map((o) => o.created_by).filter(Boolean))] as string[];
  const { data: premiumSubs } = posterIds.length
    ? await createAdminClient().from("subscriptions").select("user_id").in("user_id", posterIds).eq("plan", "premium").in("status", ["trialing", "active", "past_due"])
    : { data: [] as { user_id: string }[] };
  const premiumPosters = new Set((premiumSubs ?? []).map((s) => s.user_id));
  const scored = (o: Opportunity) => {
    const s = scoreOpportunity(o, profile, now);
    return o.created_by && premiumPosters.has(o.created_by) ? { ...s, score: Math.min(99, s.score + 8), reasons: [...s.reasons, "Featured poster"] } : s;
  };

  const matches = category
    ? open.slice(0, limit).map(scored) // newest first
    : open.map(scored).sort((a, b) => b.score - a.score).slice(0, limit);

  // The poster's id is only used server-side for Apply; don't hand it out.
  return NextResponse.json({
    profile,
    matches: matches.map(({ created_by, description, ...m }) => ({
      ...m,
      canApply: !!created_by,
      fromNetwork: !!created_by && network.has(created_by),
      summary: description ? description.slice(0, 160) : null,
    })),
  });
}
