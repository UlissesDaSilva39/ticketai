import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanQuery, describeSearch, MAX_SAVED_SEARCHES } from "@/lib/gear/offers";
import { locateArea } from "@/lib/gear/geo";

export const dynamic = "force-dynamic";

// GET  /api/marketplace/alerts: your "Alert me" searches
// POST /api/marketplace/alerts { dept, cat, q, cond, min, max, near, radius, shops, offers }
export async function GET() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const { data } = await createAdminClient().from("marketplace_saved_searches").select("id, label, query, active, created_at, last_alert_at").eq("user_id", user.id).eq("active", true).order("created_at", { ascending: false });
  return NextResponse.json({ alerts: data ?? [] });
}
export async function POST(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to get alerts." }, { status: 401 });
  const q = cleanQuery(await req.json().catch(() => ({})));
  if (!q.dept && !q.q) return NextResponse.json({ error: "Pick a section or search for something first." }, { status: 400 });
  if (q.near) {
    const pt = await locateArea(q.near);
    if (pt) Object.assign(q, { nearLat: pt.lat, nearLng: pt.lng });
  }
  const admin = createAdminClient();
  const { count } = await admin.from("marketplace_saved_searches").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("active", true);
  if ((count ?? 0) >= MAX_SAVED_SEARCHES) return NextResponse.json({ error: `You can have ${MAX_SAVED_SEARCHES} alerts. Remove one in Saved items → Gear.` }, { status: 400 });
  const label = describeSearch(q);
  const { error } = await admin.from("marketplace_saved_searches").insert({ user_id: user.id, query: q, label, active: true, email: true });
  if (error) return NextResponse.json({ error: "Couldn't save the alert." }, { status: 500 });
  return NextResponse.json({ ok: true, label });
}
