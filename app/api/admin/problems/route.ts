import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { queue } from "@/lib/problems/server";

export const dynamic = "force-dynamic";

// GET /api/admin/problems?filter=open|review|all (admins only)
export async function GET(req: NextRequest) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const f = new URL(req.url).searchParams.get("filter");
  const r = await queue(f === "review" || f === "all" ? f : "open");
  return NextResponse.json({ ready: r.ready, cases: r.cases.map((c) => ({ ...c, buyerName: r.names.get(c.buyer_id), sellerName: r.names.get(c.seller_id) })) }, { headers: { "cache-control": "no-store" } });
}
