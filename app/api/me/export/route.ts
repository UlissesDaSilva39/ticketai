import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/me/export: "Download my data" (UK GDPR right of access).
// One JSON file with the member's own records. Each section is
// [table, column that holds the member's id]. A section the database doesn't
// have yet is listed under "skipped" instead of failing the download.
const SECTIONS: [string, string][] = [
  ["posts", "author_id"], ["post_comments", "author_id"], ["post_likes", "user_id"], ["saved_posts", "user_id"], ["stories", "author_id"],
  ["profile_comments", "author_id"], ["articles", "author_id"], ["collab_posts", "author_id"],
  ["follows", "follower_id"], ["friendships", "user_id"], ["friendships", "friend_id"], ["user_blocks", "blocker_id"],
  ["grid_groups", "owner_id"], ["grid_group_members", "user_id"],
  ["notifications", "user_id"], ["notification_preferences", "user_id"],
  ["events", "organizer_id"], ["event_interest", "user_id"], ["tickets", "user_id"], ["orders", "user_id"],
  ["marketplace_listings", "seller_id"], ["marketplace_orders", "buyer_id"], ["marketplace_orders", "seller_id"],
  ["marketplace_offers", "buyer_id"], ["marketplace_offers", "seller_id"], ["marketplace_saves", "user_id"], ["marketplace_saved_searches", "user_id"],
  ["service_listings", "seller_id"], ["service_orders", "buyer_id"], ["service_orders", "seller_id"], ["service_quotes", "buyer_id"], ["service_quotes", "seller_id"],
  ["licence_listings", "owner_id"], ["licence_deals", "buyer_id"], ["licence_deals", "seller_id"],
  ["merch", "artist_id"], ["merch_orders", "buyer_id"], ["bookings", "booker_id"], ["bookings", "artist_id"],
  ["submissions", "sender_id"], ["reviewers", "user_id"], ["live_streams", "host_id"], ["gift_sends", "sender_id"], ["coin_wallets", "user_id"], ["coin_purchases", "user_id"],
  ["backstage_tiers", "artist_id"], ["user_memberships", "user_id"], ["subscriptions", "user_id"], ["pro_grants", "user_id"], ["boosts", "owner_id"],
  ["payout_accounts", "user_id"], ["referral_codes", "user_id"], ["referrals", "referrer_id"],
  ["splits", "user_id"], ["royalty_statements", "user_id"], ["royalty_lines", "user_id"], ["distribution_releases", "owner_id"],
  ["link_pages", "user_id"], ["link_items", "user_id"], ["platform_stats", "user_id"], ["insights_reports", "user_id"],
  ["newsletters", "owner_id"], ["newsletter_subscriptions", "user_id"], ["saved_searches", "user_id"], ["survey_responses", "user_id"], ["support_requests", "user_id"],
];
const MAX_ROWS = 5000;

export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const rl = await rateLimitShared(`export:${user.id}`, 3, 60 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "You can download your data 3 times an hour. Please try again later." }, { status: 429 });

  const admin = createAdminClient();
  const data: Record<string, unknown[]> = {};
  const skipped: string[] = [];
  const read = async (table: string, col: string) => {
    const { data: rows, error } = await admin.from(table).select("*").eq(col, user.id).limit(MAX_ROWS);
    if (error) { skipped.push(`${table}.${col}`); return; }
    if (rows?.length) data[`${table} (${col.replace(/_id$/, "")})`] = rows;
  };

  const [{ data: profile }] = await Promise.all([admin.from("profiles").select("*").eq("id", user.id).maybeSingle(), ...SECTIONS.map(([t, c]) => read(t, c))]);

  // Messages: every conversation you're in, with its messages.
  const { data: convs } = await admin.from("conversations").select("*").or(`participant_a.eq.${user.id},participant_b.eq.${user.id}`).limit(MAX_ROWS);
  if (convs?.length) {
    data["conversations"] = convs;
    const { data: msgs, error } = await admin.from("messages").select("*").in("conversation_id", convs.map((c) => c.id)).order("created_at").limit(MAX_ROWS * 4);
    if (!error && msgs?.length) data["messages"] = msgs;
  }

  const file = {
    about: "Your data from GRID. Each section is a list of records from our database that belong to you. Payment card details are held by Stripe, not GRID.",
    exported_at: new Date().toISOString(),
    account: { id: user.id, email: user.email ?? null, created_at: user.created_at, last_sign_in_at: user.last_sign_in_at ?? null },
    profile: profile ?? null,
    ...data,
    not_included: skipped.length ? skipped : undefined,
  };
  return new NextResponse(JSON.stringify(file, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="grid-my-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
