import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { entitlement } from "@/lib/entitlements/server";
import { gearMoney } from "@/lib/gear/catalog";

export const dynamic = "force-dynamic";

// POST /api/marketplace/gear/checkout { listingId, method: "delivery" | "collection" }
// The buyer pays the price (+ delivery). GRID holds the money until they have the gear;
// the seller pays GRID's fee (6%, or 3% for Premium sellers) out of the sale.
export async function POST(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to buy." }, { status: 401 });
  if (!rateLimit(`gear-checkout:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const listingId = String(b.listingId ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  const admin = createAdminClient();
  const { data: g } = await admin.from("marketplace_listings").select("id, seller_id, kind, title, price_pence, status, quantity, shipping_pence, collection, cover_url").eq("id", listingId).maybeSingle();
  if (!g || g.kind !== "gear" || g.status !== "active" || (g.quantity ?? 0) < 1) return NextResponse.json({ error: "Sorry, this has sold or is no longer available." }, { status: 404 });
  if (g.seller_id === user.id) return NextResponse.json({ error: "You can't buy your own gear." }, { status: 400 });
  const method = b.method === "collection" ? "collection" : "delivery";
  if (method === "delivery" && g.shipping_pence === null) return NextResponse.json({ error: "This item is collection only." }, { status: 400 });
  if (method === "collection" && !g.collection) return NextResponse.json({ error: "This item can't be collected; choose delivery." }, { status: 400 });

  // Paying an agreed offer: use the agreed price (only the buyer, only before it expires).
  let price = g.price_pence;
  let offerId: string | null = null;
  if (typeof b.offerId === "string" && /^[0-9a-f-]{36}$/i.test(b.offerId)) {
    const { data: o } = await admin.from("marketplace_offers").select("id, listing_id, buyer_id, status, agreed_pence, expires_at").eq("id", b.offerId).maybeSingle();
    if (!o || o.buyer_id !== user.id || o.listing_id !== g.id || o.status !== "accepted" || !o.agreed_pence || new Date(o.expires_at).getTime() <= Date.now()) return NextResponse.json({ error: "That offer has expired or isn't agreed yet." }, { status: 409 });
    price = o.agreed_pence;
    offerId = o.id;
  }
  const shipping = method === "delivery" ? g.shipping_pence ?? 0 : 0;
  const rate = await entitlement(g.seller_id, "gear_fee_rate");
  const m = gearMoney(price, shipping, rate);
  const { data: order, error } = await admin
    .from("marketplace_orders")
    .insert({ listing_id: g.id, buyer_id: user.id, seller_id: g.seller_id, amount_pence: m.sellerGets, fee_pence: m.fee, total_pence: m.buyerPays, delivery_method: method, shipping_pence: shipping, held: true, ...(offerId ? { offer_id: offerId } : {}) })
    .select("id")
    .single();
  if (error || !order) {
    console.error("[gear/checkout]", error?.message);
    return NextResponse.json({ error: "Could not start checkout. Please try again." }, { status: 500 });
  }
  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: user.id,
      customer_email: user.email ?? undefined,
      line_items: [
        { quantity: 1, price_data: { currency: "gbp", unit_amount: price, product_data: { name: offerId ? `${g.title} (agreed offer)` : g.title, ...(g.cover_url ? { images: [g.cover_url] } : {}) } } },
        ...(shipping > 0 ? [{ quantity: 1, price_data: { currency: "gbp", unit_amount: shipping, product_data: { name: "Tracked delivery" } } }] : []),
      ],
      ...(method === "delivery" ? { shipping_address_collection: { allowed_countries: ["GB"] as ["GB"] } } : {}),
      metadata: { type: "marketplace", kind: "gear", order_id: order.id, listing_id: g.id, user_id: user.id, delivery_method: method },
      payment_intent_data: { metadata: { type: "marketplace", kind: "gear", order_id: order.id } },
      success_url: `${origin}/marketplace/orders?purchase=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/marketplace/gear/${g.id}?purchase=cancelled`,
    });
    await admin.from("marketplace_orders").update({ stripe_session_id: session.id }).eq("id", order.id);
    return NextResponse.json({ url: session.url });
  } catch (e) {
    await admin.from("marketplace_orders").update({ status: "cancelled" }).eq("id", order.id);
    console.error("[gear/checkout] stripe", e);
    return NextResponse.json({ error: "Payment provider error. Please try again." }, { status: 502 });
  }
}
