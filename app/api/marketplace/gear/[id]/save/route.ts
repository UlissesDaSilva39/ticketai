import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// POST /api/marketplace/gear/<id>/save  → save (and get price-drop alerts)
// DELETE /api/marketplace/gear/<id>/save → unsave
async function gate(params: Promise<{ id: string }>) {
  const { id } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return { res: NextResponse.json({ error: "Please log in to save gear." }, { status: 401 }) };
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { res: NextResponse.json({ error: "Not found." }, { status: 404 }) };
  return { id, user };
}
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await gate(params);
  if ("res" in g) return g.res;
  const admin = createAdminClient();
  const { data: l } = await admin.from("marketplace_listings").select("price_pence, kind").eq("id", g.id).maybeSingle();
  if (!l || l.kind !== "gear") return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { error } = await admin.from("marketplace_saves").upsert({ user_id: g.user.id, listing_id: g.id, saved_price_pence: l.price_pence }, { onConflict: "user_id,listing_id", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  return NextResponse.json({ ok: true, saved: true });
}
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await gate(params);
  if ("res" in g) return g.res;
  await createAdminClient().from("marketplace_saves").delete().eq("user_id", g.user.id).eq("listing_id", g.id);
  return NextResponse.json({ ok: true, saved: false });
}
