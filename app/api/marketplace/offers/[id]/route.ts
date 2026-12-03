import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { OFFER_HOURS, offerActions, type OfferRow } from "@/lib/gear/offers";
import { tellOffer } from "@/lib/gear/notify";

export const dynamic = "force-dynamic";
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

// POST /api/marketplace/offers/<id> { action, counter_pence? }
//   seller: accept | decline | counter      buyer: accept_counter | withdraw
// Once agreed, the buyer has 48 hours to pay at the agreed price.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const admin = createAdminClient();
  const { data: o } = await admin.from("marketplace_offers").select("id, listing_id, buyer_id, seller_id, status, amount_pence, counter_pence, agreed_pence, expires_at").eq("id", id).maybeSingle();
  if (!o || (o.buyer_id !== user.id && o.seller_id !== user.id)) return NextResponse.json({ error: "Offer not found." }, { status: 404 });
  const role = o.seller_id === user.id ? "seller" : "buyer";
  const can = offerActions(o as OfferRow, role) as unknown as Record<string, boolean | undefined>;
  const b = await req.json().catch(() => ({}));
  const action = String(b.action ?? "");
  if (!can[action]) return NextResponse.json({ error: "That isn't possible on this offer now." }, { status: 409 });
  const { data: g } = await admin.from("marketplace_listings").select("title, price_pence").eq("id", o.listing_id).maybeSingle();
  const title = g?.title ?? "your gear";
  const now = new Date();
  const later = new Date(now.getTime() + OFFER_HOURS * 3600e3).toISOString();
  let patch: Record<string, unknown> = { responded_at: now.toISOString() };
  if (action === "accept") {
    patch = { ...patch, status: "accepted", agreed_pence: o.amount_pence, expires_at: later };
    await tellOffer(o.buyer_id, `Offer accepted: ${title} for ${gbp(o.amount_pence)}`, `Pay within ${OFFER_HOURS} hours to secure it.`);
  } else if (action === "decline") {
    patch = { ...patch, status: "declined" };
    await tellOffer(o.buyer_id, `Offer declined: ${title}`, "The seller declined your offer. You can still buy it at the listed price.");
  } else if (action === "counter") {
    const c = Math.round(Number(b.counter_pence));
    if (!Number.isFinite(c) || c <= o.amount_pence || c >= (g?.price_pence ?? Infinity)) return NextResponse.json({ error: "A counter-offer must be between their offer and your price." }, { status: 400 });
    patch = { ...patch, status: "countered", counter_pence: c, expires_at: later };
    await tellOffer(o.buyer_id, `Counter-offer: ${title} for ${gbp(c)}`, `The seller would take ${gbp(c)}. Accept within ${OFFER_HOURS} hours.`);
  } else if (action === "accept_counter") {
    patch = { ...patch, status: "accepted", agreed_pence: o.counter_pence, expires_at: later };
    await tellOffer(o.seller_id, `Counter-offer accepted: ${title}`, `The buyer agreed to ${gbp(o.counter_pence ?? 0)} and has ${OFFER_HOURS} hours to pay.`);
  } else if (action === "withdraw") {
    patch = { ...patch, status: "withdrawn" };
  }
  const { error } = await admin.from("marketplace_offers").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
