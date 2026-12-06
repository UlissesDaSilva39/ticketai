import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlement } from "@/lib/entitlements/server";
import { feePercentLabel } from "@/lib/fees";
import { stripe } from "@/lib/stripe";
import { rateLimit } from "@/lib/rate-limit";
import { UUID, hiddenUserIds } from "@/lib/privacy/blocks";
import { gridFeeFor, todayUtc } from "@/lib/licensing/agreement";
import { people, sha256 } from "@/lib/writers/server";
import { REMIX_TERMS_VERSION, remixTerms } from "@/lib/remix/terms";
import { hasStems, loadTrack, notifyStemsSold } from "@/lib/remix/server";
import { signedIn, text } from "@/lib/remix/route-helpers";

export const dynamic = "force-dynamic";

// POST /api/remix/tracks/:id/checkout { legalName, agreed: true, termsVersion }
// Freezes the Remix Licence the remixer accepted. Free stems are unlocked straight away;
// paid stems go through Stripe (stems price + GRID fee).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`remix-checkout:${u.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const legalName = text(b.legalName, 200);
  if (legalName.length < 2) return NextResponse.json({ error: "Type your full name to accept the Remix Licence." }, { status: 400 });
  if (b.agreed !== true) return NextResponse.json({ error: "Please tick the box to accept the Remix Licence." }, { status: 400 });
  if (b.termsVersion !== REMIX_TERMS_VERSION) return NextResponse.json({ error: "The terms have been updated. Refresh the page and review them again." }, { status: 409 });

  const t = await loadTrack(id);
  if (!t || t.status !== "open" || (await hiddenUserIds(u.id)).includes(t.owner_id as string)) return NextResponse.json({ error: "This track isn't open for remixes." }, { status: 404 });
  if (t.owner_id === u.id) return NextResponse.json({ error: "These are your own stems." }, { status: 400 });
  if (await hasStems(id, u.id)) return NextResponse.json({ error: "You already have these stems.", bought: true }, { status: 409 });

  const admin = createAdminClient();
  const ppl = await people([t.owner_id as string]);
  const amount = Number(t.stems_price_pence) || 0;
  const feeRate = amount > 0 ? await entitlement(t.owner_id as string, "seller_fee_rate") : 0;
  const fee = amount > 0 ? gridFeeFor(amount, feeRate) : 0;
  const terms = remixTerms({
    trackTitle: t.title as string, artistName: t.artist_name as string, licensorName: ppl.get(t.owner_id as string)?.name ?? (t.artist_name as string),
    remixerName: legalName, stemsPricePence: amount, artistPct: Number(t.artist_pct), date: todayUtc(),
  });
  const now = new Date().toISOString();
  const { data: p, error } = await admin.from("remix_purchases").insert({
    track_id: id, buyer_id: u.id, seller_id: t.owner_id, amount_pence: amount, fee_pence: fee, total_pence: amount + fee,
    status: amount > 0 ? "pending" : "paid", paid_at: amount > 0 ? null : now, created_at: now,
    terms_version: REMIX_TERMS_VERSION, terms_text: terms, terms_sha256: sha256(terms), buyer_legal_name: legalName,
  }).select("id, track_id, seller_id, buyer_id, amount_pence").single();
  if (error || !p) return NextResponse.json({ error: "Couldn't start. Please try again." }, { status: 500 });

  if (amount === 0) {
    await notifyStemsSold(p);
    return NextResponse.json({ paid: true });
  }
  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: u.id,
      customer_email: u.email ?? undefined,
      line_items: [
        { quantity: 1, price_data: { currency: "gbp", unit_amount: amount, product_data: { name: `Stems + Remix Licence: "${t.title}" by ${t.artist_name}` } } },
        ...(fee > 0 ? [{ quantity: 1, price_data: { currency: "gbp", unit_amount: fee, product_data: { name: `GRID fee (${feePercentLabel(feeRate)})` } } }] : []),
      ],
      metadata: { type: "remix_stems", purchase_id: p.id, track_id: id, user_id: u.id },
      payment_intent_data: { metadata: { type: "remix_stems", purchase_id: p.id } },
      success_url: `${origin}/remix/track/${id}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/remix/track/${id}?cancelled=1`,
    });
    await admin.from("remix_purchases").update({ stripe_session_id: session.id }).eq("id", p.id);
    return NextResponse.json({ url: session.url });
  } catch (e) {
    await admin.from("remix_purchases").update({ status: "cancelled" }).eq("id", p.id);
    console.error("[remix/checkout] stripe", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Payments aren't available right now. Please try again." }, { status: 502 });
  }
}
