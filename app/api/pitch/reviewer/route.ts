import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { REVIEWER_GENRES } from "@/lib/submissions/catalog";
import { PRICE_MAX, PRICE_MIN, isReviewerKind } from "@/lib/promote/pitch";

export const dynamic = "force-dynamic";

// PUT /api/pitch/reviewer { kind, headline, genres[], linkUrl?, reach?, pricePence, active? }
// Start receiving tracks, or update your reviewer profile. Changing the playlist link removes the Verified badge.
export async function PUT(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!(await rateLimitShared(`pitch-reviewer:${user.id}`, 30, 60 * 60 * 1000)).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (!isReviewerKind(b.kind)) return NextResponse.json({ error: "Choose what kind of reviewer you are." }, { status: 400 });
  const headline = String(b.headline ?? "").trim().replace(/\s+/g, " ");
  if (headline.length < 3 || headline.length > 120) return NextResponse.json({ error: "Write a headline (3 to 120 characters)." }, { status: 400 });
  const genres = Array.isArray(b.genres) ? [...new Set((b.genres as unknown[]).filter((g): g is string => typeof g === "string" && REVIEWER_GENRES.includes(g)))].slice(0, 6) : [];
  if (!genres.length) return NextResponse.json({ error: "Pick at least one genre." }, { status: 400 });
  const price = Math.round(Number(b.pricePence));
  if (!(price >= PRICE_MIN && price <= PRICE_MAX)) return NextResponse.json({ error: "Set a price between £1.99 and £50." }, { status: 400 });
  const link = b.linkUrl ? String(b.linkUrl).trim() : "";
  if (link && !/^https:\/\/[^\s<>"']{4,290}$/.test(link)) return NextResponse.json({ error: "The link must start with https://" }, { status: 400 });
  const reach = b.reach === "" || b.reach == null ? null : Math.round(Number(b.reach));
  if (reach !== null && !(reach >= 0 && reach <= 100_000_000)) return NextResponse.json({ error: "Enter your followers or listeners as a number." }, { status: 400 });
  const admin = createAdminClient();
  const { data: cur } = await admin.from("reviewers").select("link_url, verified").eq("user_id", user.id).maybeSingle();
  const row: Record<string, unknown> = {
    user_id: user.id, kind: b.kind, headline, genres, link_url: link || null, reach, price_pence: price,
    accepts_demos: true, accepts_messages: true, active: b.active !== false, updated_at: new Date().toISOString(),
  };
  if (cur?.verified && (cur.link_url ?? "") !== (link || "")) { row.verified = false; row.verify_requested_at = null; }
  if (!cur) row.created_at = new Date().toISOString();
  const { error } = await admin.from("reviewers").upsert(row, { onConflict: "user_id" });
  if (error) { console.error("[pitch/reviewer]", error.message); return NextResponse.json({ error: "Reviewer profiles are being set up. Try again soon." }, { status: 503 }); }
  return NextResponse.json({ ok: true, unverified: !!(cur?.verified && row.verified === false) });
}
