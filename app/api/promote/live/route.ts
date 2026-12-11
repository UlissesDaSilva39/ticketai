import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { myPromotions } from "@/lib/promote/server";
import { outcome } from "@/lib/promote/results";
import { isPromoKind } from "@/lib/promote/catalog";

export const dynamic = "force-dynamic";

// GET /api/promote/live — the member's boost that's running now (soonest to end), with its real results so far.
// Paid boosts count views and clicks; the Premium monthly boost shows likes and replies since it started.
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ live: null });
  const running = await myPromotions(user.id).catch(() => []);
  const top = running[0];
  if (!top) return NextResponse.json({ live: null });

  const admin = createAdminClient();
  let refId = "";
  let stats: { label: string; value: number }[] = [];
  if (top.kind === "premium_post") {
    const { data: pb } = await admin.from("post_boosts").select("post_id, starts_at").eq("id", top.id).maybeSingle();
    refId = String(pb?.post_id ?? "");
    const since = String(pb?.starts_at ?? new Date().toISOString());
    const [likes, replies] = await Promise.all([
      admin.from("post_likes").select("post_id", { count: "exact", head: true }).eq("post_id", refId).gte("created_at", since),
      admin.from("post_comments").select("id", { count: "exact", head: true }).eq("post_id", refId).gte("created_at", since),
    ]);
    stats = [{ label: "likes", value: likes.error ? 0 : likes.count ?? 0 }, { label: "replies", value: replies.error ? 0 : replies.count ?? 0 }];
  } else {
    const { data: b } = await admin.from("boosts").select("*").eq("id", top.id).maybeSingle();
    if (b) {
      refId = String(b.ref_id);
      const r = await outcome(b as Parameters<typeof outcome>[0]).catch(() => null);
      if (r) stats = [{ label: "saw it", value: r.views }, { label: "clicked", value: r.clicks }, ...(r.extra ? [r.extra] : [{ label: "new followers", value: r.followers }])];
    }
  }
  const kind = top.kind === "premium_post" ? "post" : top.kind;
  let image: string | null = null;
  if (kind === "post" && refId) image = ((await admin.from("posts").select("image_url").eq("id", refId).maybeSingle()).data?.image_url as string) ?? null;

  return NextResponse.json({
    live: {
      title: top.title,
      label: top.label,
      href: top.href,
      endsAt: top.endsAt,
      image,
      stats,
      premium: top.kind === "premium_post",
      extendHref: isPromoKind(kind) && refId ? `/boost?kind=${kind}&id=${refId}` : "/boost",
      more: running.length - 1,
    },
  });
}
