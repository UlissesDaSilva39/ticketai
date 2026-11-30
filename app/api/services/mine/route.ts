import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// GET /api/services/mine: my listings (active and paused).
export async function GET() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data, error } = await createAdminClient()
    .from("service_listings")
    .select("id, category, specialty, title, status, packages, views, rating_avg, rating_count, orders_completed, created_at")
    .eq("seller_id", user.id)
    .neq("status", "deleted")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ listings: [], setupPending: true });
  return NextResponse.json({ listings: data ?? [] });
}
