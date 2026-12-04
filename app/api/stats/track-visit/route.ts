import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const admin = createAdminClient();
    // One visit per person every 30 minutes, so the counter can't be pumped up.
    if (!rateLimit(`site-visit:${clientIp(req.headers)}`, 1, 30 * 60 * 1000).ok) {
      const { data } = await admin.from("site_stats").select("total_visits").eq("id", "discover").maybeSingle();
      return NextResponse.json({ total_visits: Number(data?.total_visits || 0) });
    }

    const { data: current } = await admin
      .from("site_stats")
      .select("total_visits")
      .eq("id", "discover")
      .single();

    const newCount = Number(current?.total_visits || 0) + 1;

    await admin
      .from("site_stats")
      .update({ total_visits: newCount, updated_at: new Date().toISOString() })
      .eq("id", "discover");

    return NextResponse.json({ total_visits: newCount });
  } catch {
    return NextResponse.json({ success: false }, { status: 200 });
  }
}
