import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

// GET /api/tips/received?ids=<post id>,<post id>  -> { totals: { [postId]: pence } }
// What the signed-in creator has earned in tips on their own posts (their 70% share).
export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const ids = [...new Set((req.nextUrl.searchParams.get("ids") ?? "").split(",").filter((x) => UUID.test(x)))].slice(0, 50);
  if (!ids.length) return NextResponse.json({ totals: {} });
  const { data, error } = await createAdminClient()
    .from("tip_sends")
    .select("target_id, creator_earn_pence")
    .eq("creator_id", user.id)
    .eq("target_type", "post")
    .eq("status", "active")
    .in("target_id", ids);
  if (error) return NextResponse.json({ totals: {} });
  const totals: Record<string, number> = {};
  for (const t of data ?? []) totals[t.target_id] = (totals[t.target_id] ?? 0) + (t.creator_earn_pence ?? 0);
  return NextResponse.json({ totals });
}
