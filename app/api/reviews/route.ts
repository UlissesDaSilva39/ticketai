import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { isReviewKind } from "@/lib/reviews/core";
import { ratingsFor, reviewsAbout, writeReview } from "@/lib/reviews/server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

// GET /api/reviews?person=<id>&as=seller|buyer -> rating summary + latest reviews (public)
export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const person = sp.get("person") ?? "";
  if (!UUID.test(person)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  const dir = sp.get("as") === "buyer" ? "seller_to_buyer" : "buyer_to_seller";
  const [ratings, reviews] = await Promise.all([ratingsFor([person]), reviewsAbout(person, dir, user?.id ?? null, Math.min(50, Number(sp.get("limit")) || 20))]);
  return NextResponse.json({ summary: ratings.get(person), reviews }, { headers: { "cache-control": "no-store" } });
}

// POST /api/reviews { kind, orderId, rating, tags[], body } -> writes (or, within 48 hours, edits) my review of an order
export async function POST(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!rateLimit(`review-write:${user.id}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (!isReviewKind(b.kind) || typeof b.orderId !== "string") return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const r = await writeReview(user.id, { kind: b.kind, orderId: b.orderId, rating: b.rating, tags: b.tags, body: b.body });
  return r.ok ? NextResponse.json({ ok: true, id: r.id }) : NextResponse.json({ error: r.error }, { status: r.status });
}
