import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEntitlements } from "@/lib/entitlements/server";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

// GET /api/pitch/me : my tracks to pitch, my pitch results, and (if I review) my reviewer profile and inbox.
export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const origin = new URL(req.url).origin;
  const [posts, licences, sent, rev, inbox, ent] = await Promise.all([
    quiet(admin.from("posts").select("id, audio_url, audio_title, created_at").eq("author_id", user.id).not("audio_url", "is", null).order("created_at", { ascending: false }).limit(10)),
    quiet(admin.from("licence_listings").select("id, track_title, preview_url, status").eq("owner_id", user.id).eq("status", "active").limit(10)),
    quiet(admin.from("submissions").select("status, verdict").eq("sender_id", user.id).in("status", ["sent", "replied", "refunded"]).limit(2000)),
    admin.from("reviewers").select("headline, genres, kind, reach, link_url, price_pence, verified, verify_requested_at, active, accepts_demos").eq("user_id", user.id).maybeSingle(),
    quiet(admin.from("submissions").select("status, reviewer_earn_pence").eq("reviewer_id", user.id).in("status", ["sent", "replied", "refunded"]).limit(5000)),
    getEntitlements(user.id).catch(() => null),
  ]);
  const tracks = [
    ...posts.filter((p) => /^https:\/\//.test(String(p.audio_url ?? ""))).map((p) => ({ id: `post:${p.id}`, title: (p.audio_title as string) || "Untitled track", url: p.audio_url as string })),
    ...licences.map((l) => ({ id: `licence:${l.id}`, title: l.track_title as string, url: /^https:\/\//.test(String(l.preview_url ?? "")) ? (l.preview_url as string) : `${origin}/licensing/deal/${l.id}` })),
  ];
  const replied = inbox.filter((s) => s.status === "replied");
  const done = replied.length + inbox.filter((s) => s.status === "refunded").length;
  return NextResponse.json({
    userId: user.id,
    premium: ent?.tier === "premium",
    tracks,
    pitches: { sent: sent.length, replied: sent.filter((s) => s.status === "replied").length, love: sent.filter((s) => s.verdict === "love").length },
    reviewer: rev.error ? null : rev.data ?? null,
    inbox: { waiting: inbox.filter((s) => s.status === "sent").length, earnedPence: replied.reduce((t, s) => t + (Number(s.reviewer_earn_pence) || 0), 0), replyRate: done ? Math.round((replied.length / done) * 100) : null },
  });
}
