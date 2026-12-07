import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { sellerBalance } from "@/lib/marketplace-seller";
import { logSecurityEvent } from "@/lib/security/events";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;
const OPEN_SERVICE = ["pending_payment", "in_progress", "delivered", "revision", "booked", "awaiting_balance", "performed", "disputed"];

/** What has to be finished first, so nobody loses money or is left with a half-done order. Empty = OK to delete. */
async function blockers(userId: string): Promise<string[]> {
  const admin = createAdminClient();
  const out: string[] = [];
  const q = async (p: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await p; return r.error ? [] : r.data ?? []; };
  const [bal, svcBuy, svcSell, gearBuy, gearSell, payouts, subs] = await Promise.all([
    sellerBalance(admin, userId).catch(() => null),
    q(admin.from("service_orders").select("id").eq("buyer_id", userId).in("status", OPEN_SERVICE).limit(1)),
    q(admin.from("service_orders").select("id").eq("seller_id", userId).in("status", OPEN_SERVICE).limit(1)),
    q(admin.from("marketplace_orders").select("id").eq("buyer_id", userId).eq("status", "paid").eq("held", true).is("released_at", null).is("refunded_at", null).limit(1)),
    q(admin.from("marketplace_orders").select("id").eq("seller_id", userId).eq("status", "paid").eq("held", true).is("released_at", null).is("refunded_at", null).limit(1)),
    q(admin.from("marketplace_payouts").select("id").eq("seller_id", userId).eq("status", "requested").limit(1)),
    q(admin.from("subscriptions").select("status, cancel_at_period_end").eq("user_id", userId)),
  ]);
  if (bal && bal.availablePence + bal.pendingPence > 0) out.push("You still have money in your Earnings balance. Withdraw it first (Earnings → Withdraw).");
  if (payouts.length) out.push("A withdrawal is still being paid. Wait until it arrives.");
  if (svcBuy.length || svcSell.length) out.push("You have a service booking that isn't finished. Complete or cancel it first.");
  if (gearBuy.length || gearSell.length) out.push("You have a gear order with a held payment. Wait until it's released or refunded.");
  if (subs.some((s) => s.status === "active" && !s.cancel_at_period_end)) out.push("Cancel your GRID Pro or Premium plan first (Settings → Subscription), so you aren't charged again.");
  return out;
}

// GET /api/me/delete : what still has to be done before the account can be deleted.
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ blockers: await blockers(user.id) });
}

// POST /api/me/delete { confirm: "DELETE" } : the member deletes their own account (UK GDPR right to erasure).
// Their profile and public content are removed. Payment and licence records that the law says we must keep
// (6 years) stay, with the account closed and the name removed, so it can never be signed in to again.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!(await rateLimitShared(`account-delete:${user.id}`, 5, 24 * 60 * 60 * 1000)).ok) return NextResponse.json({ error: "Too many attempts. Try again tomorrow." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (b.confirm !== "DELETE") return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });
  const left = await blockers(user.id);
  if (left.length) return NextResponse.json({ error: "Some things need finishing first.", blockers: left }, { status: 409 });

  const admin = createAdminClient();
  const id = user.id;
  const tag = `deleted-${randomUUID().slice(0, 8)}`;
  // 1. Remove the public profile and personal details straight away.
  const anon = { full_name: "Deleted member", username: tag, bio: null, avatar_url: null, cover_image: null, headline: null, city: null, website: null, instagram: null, twitter: null, spotify: null, soundcloud: null, youtube: null, label: null, is_public: false };
  const { error: pErr } = await admin.from("profiles").update(anon).eq("id", id);
  if (pErr) {
    const { error: p2 } = await admin.from("profiles").update({ full_name: "Deleted member", username: tag, bio: null, avatar_url: null, is_public: false }).eq("id", id);
    if (p2) { console.error("[me/delete] profile", p2.message); return NextResponse.json({ error: "Couldn't delete your account right now. Nothing was changed. Please try again." }, { status: 500 }); }
  }
  // 2. Their content and connections (each step best-effort; a table that doesn't exist is skipped).
  const steps: PromiseLike<unknown>[] = [
    admin.from("posts").delete().eq("author_id", id),
    admin.from("follows").delete().eq("follower_id", id),
    admin.from("follows").delete().eq("target_id", id),
    admin.from("friendships").delete().or(`user_id.eq.${id},friend_id.eq.${id}`),
    admin.from("event_interest").delete().eq("user_id", id),
    admin.from("link_pages").delete().eq("user_id", id),
    admin.from("epk_press").delete().eq("user_id", id),
    admin.from("service_listings").update({ status: "deleted" }).eq("seller_id", id),
    admin.from("marketplace_listings").update({ status: "deleted" }).eq("seller_id", id),
    admin.from("licence_listings").update({ status: "deleted" }).eq("owner_id", id),
  ];
  await Promise.all(steps.map((p) => Promise.resolve(p).catch(() => undefined)));
  // 3. Delete the login. If records we must keep still point at it, close it instead so it can't be used.
  let hard = false;
  try {
    const { error } = await admin.auth.admin.deleteUser(id);
    hard = !error;
  } catch { hard = false; }
  if (!hard) {
    try { await admin.auth.admin.updateUserById(id, { ban_duration: "876000h", email: `${tag}@deleted.invalid`, user_metadata: {} }); } catch (e) { console.error("[me/delete] close", e instanceof Error ? e.message : e); }
  }
  logSecurityEvent({ event: "account_deleted", userId: hard ? null : id, ip: clientIp(req.headers), detail: hard ? "deleted" : "closed, records kept" });
  await supabase.auth.signOut().catch(() => undefined);
  return NextResponse.json({ ok: true });
}
