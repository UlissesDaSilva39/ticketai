import { NextRequest, NextResponse } from "next/server";
import { dbFailure } from "@/lib/security/api-error";
import { OWN_ACCOUNT_INACTIVE, hasLogin, inactiveAccount, nameOf } from "@/lib/security/accounts";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import type { Addon, Package } from "@/lib/services/catalog";
import { checkoutFor, daysUntil, pickPackage, priceOrder, type Order } from "@/lib/services/orders";

export const dynamic = "force-dynamic";
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "");

// POST /api/services/<id>/checkout { tier, addons, kind, eventDate, eventTime, venue, brief }
// Creates the order from the listing's own prices and returns a Stripe Checkout URL.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to order.", code: "login" }, { status: 401 });
  if (!rateLimit(`svc-checkout:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  const admin = createAdminClient();
  const { data: l } = await admin.from("service_listings").select("*").eq("id", id).maybeSingle();
  if (!l || l.status !== "active") return NextResponse.json({ error: "This service isn't available." }, { status: 404 });
  if (l.seller_id === user.id) return NextResponse.json({ error: "You can't order your own service." }, { status: 400 });
  if (!(await hasLogin(user.id))) return NextResponse.json({ error: OWN_ACCOUNT_INACTIVE }, { status: 409 });
  if (!(await hasLogin(l.seller_id))) return NextResponse.json({ error: inactiveAccount(await nameOf(l.seller_id), "orders") }, { status: 409 });

  const b = await req.json().catch(() => ({}));
  const pkg = pickPackage(l.packages as Package[], b.tier);
  if (!pkg) return NextResponse.json({ error: "Choose a package." }, { status: 400 });
  const addons = (l.addons as Addon[]).filter((a) => Array.isArray(b.addons) && b.addons.includes(a.id));
  const kind: "remote" | "onsite" = l.mode === "both" ? (b.kind === "onsite" ? "onsite" : "remote") : l.mode;
  const brief = clean(b.brief, 3000);

  let eventDate: string | null = null;
  if (kind === "onsite") {
    eventDate = typeof b.eventDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.eventDate) ? b.eventDate : null;
    if (!eventDate || daysUntil(eventDate) < 1) return NextResponse.json({ error: "Choose an event date from tomorrow onwards." }, { status: 400 });
    if (daysUntil(eventDate) > 730) return NextResponse.json({ error: "Bookings can be made up to 2 years ahead." }, { status: 400 });
    const { data: taken } = await admin.from("service_availability").select("status").eq("seller_id", l.seller_id).eq("day", eventDate).maybeSingle();
    if (taken) return NextResponse.json({ error: "That date isn't available. Please pick another." }, { status: 409 });
    if (!clean(b.venue, 200)) return NextResponse.json({ error: "Add the venue or address." }, { status: 400 });
  } else if (brief.length < 10) {
    return NextResponse.json({ error: "Tell the seller what you need (at least 10 characters)." }, { status: 400 });
  }

  const m = await priceOrder({ sellerId: l.seller_id, basePence: pkg.price_pence, addons, kind, eventDate });
  const { data: order, error } = await admin
    .from("service_orders")
    .insert({
      listing_id: l.id,
      seller_id: l.seller_id,
      buyer_id: user.id,
      kind,
      title: `${l.title} (${pkg.name})`.slice(0, 160),
      package_tier: pkg.tier,
      brief: brief || null,
      addons,
      price_pence: m.price,
      buyer_fee_pence: m.fee,
      seller_fee_pence: m.sellerFee,
      total_pence: m.total,
      deposit_pence: m.deposit,
      balance_pence: m.balance,
      delivery_days: kind === "remote" ? pkg.delivery_days : null,
      revisions_allowed: kind === "remote" ? pkg.revisions : 0,
      event_date: eventDate,
      event_time: kind === "onsite" ? clean(b.eventTime, 20) || null : null,
      venue: kind === "onsite" ? clean(b.venue, 200) : null,
      hours: kind === "onsite" ? pkg.hours : null,
      cancellation: kind === "onsite" ? l.cancellation : null,
    })
    .select("*")
    .single<Order>();
  if (error || !order) {
    const f = dbFailure(error, "POST /api/services/[id]/checkout", "Couldn't start the order. Please try again.");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
  await admin.from("service_order_events").insert({ order_id: order.id, actor_id: user.id, kind: "created", body: brief || null });
  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  const url = await checkoutFor(order, m.deposit < m.total ? "deposit" : "full", origin, user.email);
  return NextResponse.json({ url, orderId: order.id });
}
