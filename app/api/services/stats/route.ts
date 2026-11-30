import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { responseHours } from "@/lib/services/server";

export const dynamic = "force-dynamic";
const LIVE = ["in_progress", "delivered", "revision", "booked", "awaiting_balance", "performed", "disputed"];

// GET /api/services/stats: my seller numbers (views, orders, conversion, money, ratings, response time).
export async function GET() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const [ls, os, speed] = await Promise.all([
    admin.from("service_listings").select("id, title, views, rating_avg, rating_count").eq("seller_id", user.id).neq("status", "deleted"),
    admin.from("service_orders").select("listing_id, buyer_id, status, price_pence, seller_fee_pence, seller_earn_pence, released, completed_at").eq("seller_id", user.id).neq("status", "pending_payment"),
    responseHours([user.id]),
  ]);
  if (ls.error) return NextResponse.json({ setupPending: true });
  const orders = os.data ?? [];
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const views = (ls.data ?? []).reduce((s, l) => s + (l.views ?? 0), 0);
  const buyers = new Map<string, number>();
  for (const o of orders) buyers.set(o.buyer_id, (buyers.get(o.buyer_id) ?? 0) + 1);
  const rated = (ls.data ?? []).filter((l) => l.rating_count > 0);
  return NextResponse.json({
    views,
    orders: orders.length,
    conversion: views ? Math.round((orders.length / views) * 1000) / 10 : 0,
    earnedThisMonth: orders.filter((o) => o.released && o.completed_at && new Date(o.completed_at).getTime() >= monthStart).reduce((s, o) => s + o.seller_earn_pence, 0),
    earnedTotal: orders.filter((o) => o.released).reduce((s, o) => s + o.seller_earn_pence, 0),
    inEscrow: orders.filter((o) => LIVE.includes(o.status)).reduce((s, o) => s + o.price_pence - o.seller_fee_pence, 0),
    rating: rated.length ? Math.round((rated.reduce((s, l) => s + Number(l.rating_avg) * l.rating_count, 0) / rated.reduce((s, l) => s + l.rating_count, 0)) * 10) / 10 : null,
    reviews: rated.reduce((s, l) => s + l.rating_count, 0),
    repeatBuyers: [...buyers.values()].filter((n) => n > 1).length,
    responseHours: speed.get(user.id) ?? null,
    listings: (ls.data ?? []).map((l) => {
      const n = orders.filter((o) => o.listing_id === l.id).length;
      return { id: l.id, title: l.title, views: l.views ?? 0, orders: n, conversion: l.views ? Math.round((n / l.views) * 1000) / 10 : 0, rating: Number(l.rating_avg), reviews: l.rating_count };
    }),
  });
}
