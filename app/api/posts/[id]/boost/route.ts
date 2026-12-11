import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlement } from "@/lib/entitlements/server";
import { isPublicNow } from "@/lib/posts/kinds";
import { dbFailure } from "@/lib/security/api-error";

export const dynamic = "force-dynamic";

const BOOST_HOURS = 24;

// Boost your own post: pinned at the top of the feed for 24 hours (Premium perk).
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const boostsPerMonth = await entitlement(user.id, "monthly_post_boosts");
  if (boostsPerMonth <= 0) {
    return NextResponse.json({ error: "Boosting posts is a GRID Premium feature.", upgrade: "/pro" }, { status: 402 });
  }

  const admin = createAdminClient();
  const { data: post } = await admin.from("posts").select("*").eq("id", id).maybeSingle();
  if (!post || post.author_id !== user.id) return NextResponse.json({ error: "You can only boost your own posts." }, { status: 403 });
  // Boost pins a post for everyone, so only public posts that are already live can be boosted.
  if (!isPublicNow(post)) return NextResponse.json({ error: "Only posts for Everyone that are already live can be boosted." }, { status: 400 });

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const { count } = await admin
    .from("post_boosts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("source", "premium_monthly")
    .gte("starts_at", monthStart);
  if ((count ?? 0) >= boostsPerMonth) {
    return NextResponse.json({ error: "You've used this month's boost. A new one is available on the 1st." }, { status: 429 });
  }

  const endsAt = new Date(now.getTime() + BOOST_HOURS * 3600 * 1000).toISOString();
  const { error } = await admin.from("post_boosts").insert({ post_id: id, user_id: user.id, source: "premium_monthly", ends_at: endsAt });
  if (error) {
    const f = dbFailure(error, "premium post boost", "Could not boost the post. Please try again.");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }

  return NextResponse.json({ ok: true, endsAt });
}
