import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEntitlements } from "@/lib/entitlements/server";
import { stripe } from "@/lib/stripe";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { UUID, hiddenUserIds } from "@/lib/privacy/blocks";
import { MAX_PER_PITCH, gbp, pricePitch } from "@/lib/promote/pitch";

export const dynamic = "force-dynamic";

// POST /api/pitch/checkout { reviewerIds: [], trackUrl, title, message }
// One Stripe payment for pitches to several reviewers. Each reviewer replies within
// 7 days or that part is refunded. Prices are read from the reviewers on the server.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to pitch." }, { status: 401 });
  if (!(await rateLimitShared(`pitch-checkout:${user.id}`, 20, 60 * 60 * 1000)).ok) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const ids: string[] = Array.isArray(b.reviewerIds) ? [...new Set((b.reviewerIds as unknown[]).map((x) => String(x)))] : [];
  if (!ids.length) return NextResponse.json({ error: "Add at least one reviewer to your pitch." }, { status: 400 });
  if (ids.length > MAX_PER_PITCH || ids.some((id) => !UUID.test(id))) return NextResponse.json({ error: `Pitch to up to ${MAX_PER_PITCH} reviewers at a time.` }, { status: 400 });
  if (ids.includes(user.id)) return NextResponse.json({ error: "You can't pitch to yourself." }, { status: 400 });
  const trackUrl = typeof b.trackUrl === "string" && /^https:\/\/[^\s<>"']{4,290}$/.test(b.trackUrl.trim()) ? b.trackUrl.trim() : null;
  if (!trackUrl) return NextResponse.json({ error: "Choose a track or paste a https:// link to it." }, { status: 400 });
  const title = String(b.title ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  const message = String(b.message ?? "").trim().slice(0, 1000);
  if (!title) return NextResponse.json({ error: "Give your track a title." }, { status: 400 });
  if (message.length < 10) return NextResponse.json({ error: "Write a short note to the reviewers (at least 10 characters)." }, { status: 400 });

  const admin = createAdminClient();
  const [{ data: revs }, hidden, ent] = await Promise.all([
    admin.from("reviewers").select("user_id, price_pence, active, accepts_demos").in("user_id", ids),
    hiddenUserIds(user.id),
    getEntitlements(user.id).catch(() => null),
  ]);
  const ok = (revs ?? []).filter((r) => r.active && r.accepts_demos && !hidden.includes(r.user_id as string));
  if (ok.length !== ids.length) return NextResponse.json({ error: "Some reviewers aren't taking pitches right now. Remove them and try again." }, { status: 409 });
  // Same rule as single pitches: wait for a reviewer's reply before pitching them again.
  const { data: open } = await admin.from("submissions").select("reviewer_id").eq("sender_id", user.id).in("reviewer_id", ids).eq("status", "sent");
  const waiting = [...new Set((open ?? []).map((s) => s.reviewer_id as string))];
  if (waiting.length) return NextResponse.json({ error: "You're still waiting for a reply from some of these reviewers. Remove them and try again.", waiting }, { status: 409 });
  const ordered = ids.map((id) => ok.find((r) => r.user_id === id)!);
  const price = pricePitch(ordered.map((r) => Number(r.price_pence) || 199), ent?.tier === "premium");

  const { data: batch, error } = await admin.from("pitch_batches").insert({
    sender_id: user.id, item_count: ids.length, list_pence: price.listTotal, total_pence: price.total, discount_note: price.notes.join(", ") || null, status: "pending", created_at: new Date().toISOString(),
  }).select("id").single();
  if (error || !batch) return NextResponse.json({ error: "Pitching is being set up. Try again soon." }, { status: 503 });
  const { error: subErr } = await admin.from("submissions").insert(ordered.map((r, i) => ({
    kind: "demo", sender_id: user.id, reviewer_id: r.user_id, title, track_url: trackUrl, message,
    amount_pence: price.items[i].pay, reviewer_earn_pence: price.items[i].earn, status: "pending_payment", batch_id: batch.id, created_at: new Date().toISOString(),
  })));
  if (subErr) {
    await admin.from("pitch_batches").update({ status: "cancelled" }).eq("id", batch.id);
    return NextResponse.json({ error: "Couldn't start your pitch. Try again." }, { status: 500 });
  }
  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: user.id,
      customer_email: user.email ?? undefined,
      line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: price.total, product_data: { name: `Pitch "${title}" to ${ids.length} reviewer${ids.length === 1 ? "" : "s"}`, description: `Guaranteed reply within 7 days per reviewer, or that part is refunded.${price.saved ? ` You save ${gbp(price.saved)}.` : ""}` } } }],
      metadata: { type: "pitch_batch", batch_id: batch.id, user_id: user.id },
      payment_intent_data: { metadata: { type: "pitch_batch", batch_id: batch.id } },
      success_url: `${origin}/promote?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/promote?cancelled=1`,
    });
    await admin.from("pitch_batches").update({ stripe_session_id: session.id }).eq("id", batch.id);
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error("[pitch/checkout] stripe", e instanceof Error ? e.message : e);
    await admin.from("pitch_batches").update({ status: "cancelled" }).eq("id", batch.id);
    await admin.from("submissions").update({ status: "refunded" }).eq("batch_id", batch.id).eq("status", "pending_payment");
    return NextResponse.json({ error: "Payments aren't available right now. Please try again." }, { status: 502 });
  }
}
