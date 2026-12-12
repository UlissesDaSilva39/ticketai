import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { checkReport } from "@/lib/reports/catalog";

export const dynamic = "force-dynamic";

/** Who owns the reported item (so admins see repeat offenders). Unknown = null. */
async function ownerOf(type: string, id: string): Promise<string | null> {
  const admin = createAdminClient();
  const one = async (table: string, col: string) => (await admin.from(table).select(col).eq("id", id).maybeSingle()).data as Record<string, string> | null;
  try {
    if (type === "post") return (await one("posts", "author_id"))?.author_id ?? null;
    if (type === "comment") return (await one("post_comments", "author_id"))?.author_id ?? null;
    if (type === "profile") return (await one("profiles", "id"))?.id ?? null;
    if (type === "listing" || type === "gear") return (await one("marketplace_listings", "seller_id"))?.seller_id ?? null;
    if (type === "event") return (await one("events", "organizer_id"))?.organizer_id ?? null;
    if (type === "message") return (await one("messages", "sender_id"))?.sender_id ?? null;
    if (type === "review") return (await one("reviews", "reviewer_id"))?.reviewer_id ?? null;
    if (type === "licence") return (await one("licence_listings", "owner_id"))?.owner_id ?? null;
  } catch { /* fall through */ }
  return null;
}

// POST /api/reports { targetType, targetId, reason, details }: a member reports something.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to report." }, { status: 401 });
  const rl = await rateLimitShared(`reports:${user.id}`, 20, 24 * 60 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "You've sent a lot of reports today. Please try again tomorrow." }, { status: 429 });
  const r = checkReport(await req.json().catch(() => ({})));
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  const owner = await ownerOf(r.targetType, r.targetId);
  if (owner === user.id) return NextResponse.json({ error: "You can't report your own content." }, { status: 400 });
  const { error } = await createAdminClient().from("content_reports").insert({
    reporter_id: user.id, target_type: r.targetType, target_id: r.targetId, target_owner_id: owner, reason: r.reason, details: r.details, status: "open",
  });
  // Already reported and still open: that's fine, say thanks again.
  if (error && !/duplicate|unique/i.test(error.message)) return NextResponse.json({ error: "Reporting isn't switched on yet." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
