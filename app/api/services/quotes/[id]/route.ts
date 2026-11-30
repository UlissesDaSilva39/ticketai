import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_PRICE_PENCE, MIN_PRICE_PENCE, maskContacts } from "@/lib/services/catalog";
import { checkoutFor, daysUntil, priceOrder, type Order } from "@/lib/services/orders";
import { notifyServer } from "@/lib/notify-server";

export const dynamic = "force-dynamic";

// POST /api/services/quotes/<id> { action: "offer" | "decline" | "accept", ... }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const { data: q } = await admin.from("service_quotes").select("*").eq("id", id).maybeSingle();
  if (!q || (q.seller_id !== user.id && q.buyer_id !== user.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));

  if (b.action === "offer" || b.action === "decline") {
    if (q.seller_id !== user.id) return NextResponse.json({ error: "Only the seller can reply." }, { status: 403 });
    if (q.status !== "requested") return NextResponse.json({ error: "You've already replied to this request." }, { status: 409 });
    if (b.action === "decline") {
      await admin.from("service_quotes").update({ status: "declined" }).eq("id", id).eq("status", "requested");
      await notifyServer({ userId: q.buyer_id, type: "messages", title: "Your quote request was declined", href: "/services/dashboard?tab=quotes" }).catch(() => undefined);
      return NextResponse.json({ ok: true });
    }
    const price = Math.round(Number(b.pricePence));
    if (!(price >= MIN_PRICE_PENCE && price <= MAX_PRICE_PENCE)) return NextResponse.json({ error: `Price must be between £${MIN_PRICE_PENCE / 100} and £${MAX_PRICE_PENCE / 100}.` }, { status: 400 });
    const days = Math.round(Number(b.deliveryDays)) || null;
    const note = typeof b.note === "string" ? maskContacts(b.note.trim().slice(0, 1000)).text : null;
    const { data } = await admin.from("service_quotes").update({ status: "offered", price_pence: price, delivery_days: days && days >= 1 && days <= 90 ? days : null, seller_note: note, offered_at: new Date().toISOString() }).eq("id", id).eq("status", "requested").select("id").maybeSingle();
    if (!data) return NextResponse.json({ error: "Couldn't send the offer." }, { status: 409 });
    await notifyServer({ userId: q.buyer_id, type: "messages", title: `You've got a quote: £${(price / 100).toFixed(2)}`, href: "/services/dashboard?tab=quotes" }).catch(() => undefined);
    return NextResponse.json({ ok: true });
  }

  if (b.action === "accept") {
    if (q.buyer_id !== user.id) return NextResponse.json({ error: "Only the buyer can accept." }, { status: 403 });
    if (q.status !== "offered" || !q.price_pence) return NextResponse.json({ error: "There's no offer to accept." }, { status: 409 });
    if (Date.now() - new Date(q.offered_at).getTime() > 14 * 86400000) {
      await admin.from("service_quotes").update({ status: "expired" }).eq("id", id);
      return NextResponse.json({ error: "This offer has expired (offers last 14 days). Ask for a new quote." }, { status: 409 });
    }
    const { data: l } = await admin.from("service_listings").select("id, title, mode, cancellation, status").eq("id", q.listing_id).maybeSingle();
    if (!l || l.status !== "active") return NextResponse.json({ error: "This service isn't available any more." }, { status: 404 });
    const kind: "remote" | "onsite" = q.event_date ? "onsite" : l.mode === "onsite" ? "onsite" : "remote";
    if (kind === "onsite") {
      if (!q.event_date || daysUntil(q.event_date) < 1) return NextResponse.json({ error: "The event date has passed. Ask for a new quote." }, { status: 409 });
      const { data: taken } = await admin.from("service_availability").select("day").eq("seller_id", q.seller_id).eq("day", q.event_date).maybeSingle();
      if (taken) return NextResponse.json({ error: "That date has just been booked. Ask the seller for another date." }, { status: 409 });
    }
    const venue = typeof b.venue === "string" ? b.venue.trim().slice(0, 200) : "";
    if (kind === "onsite" && !venue) return NextResponse.json({ error: "Add the venue or address.", code: "venue" }, { status: 400 });
    const m = await priceOrder({ sellerId: q.seller_id, basePence: q.price_pence, addons: [], kind, eventDate: q.event_date });
    const { data: claimed } = await admin.from("service_quotes").update({ status: "accepted" }).eq("id", id).eq("status", "offered").select("id").maybeSingle();
    if (!claimed) return NextResponse.json({ error: "Already accepted." }, { status: 409 });
    const { data: order, error } = await admin
      .from("service_orders")
      .insert({
        listing_id: l.id, quote_id: q.id, seller_id: q.seller_id, buyer_id: user.id, kind, title: `${l.title} (custom quote)`.slice(0, 160), brief: q.brief,
        price_pence: m.price, buyer_fee_pence: m.fee, seller_fee_pence: m.sellerFee, total_pence: m.total, deposit_pence: m.deposit, balance_pence: m.balance,
        delivery_days: kind === "remote" ? q.delivery_days ?? 7 : null, revisions_allowed: kind === "remote" ? 1 : 0,
        event_date: kind === "onsite" ? q.event_date : null, venue: kind === "onsite" ? venue : null, hours: q.hours, cancellation: kind === "onsite" ? l.cancellation : null,
      })
      .select("*")
      .single<Order>();
    if (error || !order) {
      await admin.from("service_quotes").update({ status: "offered" }).eq("id", id);
      return NextResponse.json({ error: "Couldn't start the order. Please try again." }, { status: 500 });
    }
    await admin.from("service_order_events").insert({ order_id: order.id, actor_id: user.id, kind: "created", body: q.brief });
    const origin = req.headers.get("origin") ?? new URL(req.url).origin;
    return NextResponse.json({ url: await checkoutFor(order, m.deposit < m.total ? "deposit" : "full", origin, user.email) });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
