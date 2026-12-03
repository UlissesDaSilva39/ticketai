import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { checkOffer, OFFER_HOURS } from "@/lib/gear/offers";
import { tellOffer } from "@/lib/gear/notify";
import { clean } from "@/lib/support/input";

export const dynamic = "force-dynamic";
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

// POST /api/marketplace/gear/<id>/offers { amount_pence, message? }: make an offer.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to make an offer." }, { status: 401 });
  if (!rateLimit(`gear-offer:${user.id}`, 20, 24 * 60 * 60 * 1000).ok) return NextResponse.json({ error: "You've made a lot of offers today. Try again tomorrow." }, { status: 429 });
  const admin = createAdminClient();
  const { data: g } = await admin.from("marketplace_listings").select("id, seller_id, kind, title, status, quantity, price_pence, accepts_offers, min_offer_pence").eq("id", id).maybeSingle();
  if (!g || g.kind !== "gear" || g.status !== "active" || (g.quantity ?? 0) < 1) return NextResponse.json({ error: "This item is no longer available." }, { status: 404 });
  if (g.seller_id === user.id) return NextResponse.json({ error: "You can't make an offer on your own gear." }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const amount = Math.round(Number(b.amount_pence));
  const check = checkOffer(amount, g);
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
  const { data: open } = await admin.from("marketplace_offers").select("id").eq("listing_id", id).eq("buyer_id", user.id).in("status", ["pending", "countered", "accepted"]).gt("expires_at", new Date().toISOString()).limit(1);
  if (open?.length) return NextResponse.json({ error: "You already have an open offer on this. See My gear orders → Offers." }, { status: 409 });
  const { error } = await admin.from("marketplace_offers").insert({ status: "pending", listing_id: id, buyer_id: user.id, seller_id: g.seller_id, amount_pence: amount, message: clean(b.message, 500) || null, expires_at: new Date(Date.now() + OFFER_HOURS * 3600e3).toISOString() });
  if (error) return NextResponse.json({ error: "Couldn't send your offer. Please try again." }, { status: 500 });
  await tellOffer(g.seller_id, `New offer: ${gbp(amount)} for ${g.title}`, `You have ${OFFER_HOURS} hours to accept, counter or decline (asking ${gbp(g.price_pence)}).`);
  return NextResponse.json({ ok: true });
}
