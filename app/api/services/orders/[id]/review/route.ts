import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { recomputeRating } from "@/lib/services/server";
import { notifyServer } from "@/lib/notify-server";

export const dynamic = "force-dynamic";

// POST /api/services/orders/<id>/review { rating 1-5, body }: only the buyer of a completed order, once.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`svc-review:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const admin = createAdminClient();
  const { data: o } = await admin.from("service_orders").select("id, buyer_id, seller_id, listing_id, status, released, title").eq("id", id).maybeSingle();
  if (!o || o.buyer_id !== user.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (o.status !== "completed" || !o.released) return NextResponse.json({ error: "You can review once the order is complete." }, { status: 409 });
  const { rating, body } = await req.json().catch(() => ({}));
  const stars = Math.round(Number(rating));
  if (!(stars >= 1 && stars <= 5)) return NextResponse.json({ error: "Choose 1 to 5 stars." }, { status: 400 });
  // One review per order (also enforced by a unique index in the database).
  const { data: existing } = await admin.from("service_reviews").select("id").eq("order_id", o.id).maybeSingle();
  if (existing) return NextResponse.json({ error: "You've already reviewed this order." }, { status: 409 });
  const text = typeof body === "string" ? body.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, 2000) : "";
  const { error } = await admin.from("service_reviews").insert({ order_id: o.id, listing_id: o.listing_id, seller_id: o.seller_id, buyer_id: user.id, rating: stars, body: text || null });
  if (error) return NextResponse.json({ error: error.code === "23505" ? "You've already reviewed this order." : "Couldn't save your review." }, { status: error.code === "23505" ? 409 : 500 });
  if (o.listing_id) await recomputeRating(o.listing_id);
  await notifyServer({ userId: o.seller_id, type: "messages", title: `New ${stars}-star review`, body: o.title, href: `/services/orders/${o.id}` }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
