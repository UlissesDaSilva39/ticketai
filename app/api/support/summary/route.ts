import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { shopCounts } from "@/lib/posts/shop-server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

// GET /api/support/summary?userId=<id> : public numbers for the "Support <name>" card on profiles and EPKs:
// how many people supported them in the last 30 days (no names) and how many things they sell.
export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("userId") ?? "";
  if (!UUID.test(userId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`support-summary:${ip}`, 120, 60_000).ok) return NextResponse.json({ error: "Slow down" }, { status: 429 });
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [tips, shop] = await Promise.all([
    createAdminClient().from("tip_sends").select("sender_id").eq("creator_id", userId).eq("status", "active").gte("created_at", since).limit(5000),
    shopCounts([userId]).catch(() => ({} as Record<string, number>)),
  ]);
  const supporters = tips.error ? 0 : new Set((tips.data ?? []).map((t) => t.sender_id as string)).size;
  return NextResponse.json({ supporters30: supporters, shop: shop[userId] ?? 0 }, { headers: { "cache-control": "public, max-age=60" } });
}
