import { NextRequest, NextResponse } from "next/server";
import { me } from "../_auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { milestones } from "@/lib/create/core";

export const dynamic = "force-dynamic";
const STEPS: Record<string, number[]> = { sales: [1, 10, 50, 100], followers: [100, 500, 1000] };

// GET: the newest milestones reached and not yet celebrated (sales on GRID, followers).
export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ milestones: [] });
  const admin = createAdminClient();
  const [orders, deals, followers, seen] = await Promise.all([
    admin.from("marketplace_orders").select("id", { count: "exact", head: true }).eq("seller_id", user.id).eq("status", "paid"),
    admin.from("licence_deals").select("id", { count: "exact", head: true }).eq("seller_id", user.id).eq("status", "active"),
    admin.from("follows").select("id", { count: "exact", head: true }).eq("target_id", user.id),
    admin.from("milestones_seen").select("key").eq("user_id", user.id),
  ]);
  if (seen.error) return NextResponse.json({ milestones: [] }); // tables not created yet
  return NextResponse.json({ milestones: milestones({ sales: (orders.count ?? 0) + (deals.count ?? 0), followers: followers.count ?? 0 }, new Set((seen.data ?? []).map((r) => r.key as string))) });
}

// POST { key } : a milestone was shown (it and the smaller ones aren't shown again).
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const key = String((await req.json().catch(() => ({}))).key ?? "");
  const m = key.match(/^(sales|followers)_(\d+)$/);
  if (!m || !STEPS[m[1]].includes(Number(m[2]))) return NextResponse.json({ error: "Unknown milestone" }, { status: 400 });
  const rows = STEPS[m[1]].filter((n) => n <= Number(m[2])).map((n) => ({ user_id: user.id, key: `${m[1]}_${n}` }));
  await createAdminClient().from("milestones_seen").upsert(rows, { onConflict: "user_id,key", ignoreDuplicates: true });
  return NextResponse.json({ ok: true });
}
