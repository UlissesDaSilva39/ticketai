import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { isOrderKind } from "@/lib/problems/core";
import { myCases, openCase } from "@/lib/problems/server";

export const dynamic = "force-dynamic";

// GET /api/problems -> my cases (buying and selling)
export async function GET() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const r = await myCases(user.id);
  return NextResponse.json({ ready: r.ready, cases: r.cases.map((c) => ({ ...c, buyerName: r.names.get(c.buyer_id), sellerName: r.names.get(c.seller_id), mine: c.buyer_id === user.id ? "buyer" : "seller" })) }, { headers: { "cache-control": "no-store" } });
}

// POST /api/problems { kind, orderId, reason, details, photos[] } -> opens a case (buyers only)
export async function POST(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!rateLimit(`problem-open:${user.id}`, 10, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many reports. Please try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (!isOrderKind(b.kind) || typeof b.orderId !== "string") return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const r = await openCase(user.id, { kind: b.kind, orderId: b.orderId, reason: b.reason, details: b.details, photos: b.photos });
  if (!r.ok) return NextResponse.json({ error: r.error, caseNo: r.caseNo ?? null }, { status: r.status });
  return NextResponse.json({ ok: true, caseNo: r.caseNo });
}
