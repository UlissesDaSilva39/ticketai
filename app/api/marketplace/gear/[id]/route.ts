import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_GEAR_PENCE, MIN_GEAR_PENCE } from "@/lib/gear/catalog";
import { alertPriceDrop } from "@/lib/gear/notify";

export const dynamic = "force-dynamic";

// PATCH /api/marketplace/gear/<id> { price_pence?, quantity?, status? }: the seller updates their gear.
// Lowering the price keeps the old one, so buyers see "Price dropped".
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const admin = createAdminClient();
  const { data: g } = await admin.from("marketplace_listings").select("seller_id, title, price_pence, original_price_pence, status, kind").eq("id", id).maybeSingle();
  if (!g || g.kind !== "gear" || g.seller_id !== user.id || g.status === "deleted") return NextResponse.json({ error: "Not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (b.price_pence !== undefined) {
    const p = Math.round(Number(b.price_pence));
    if (!Number.isFinite(p) || p < MIN_GEAR_PENCE || p > MAX_GEAR_PENCE) return NextResponse.json({ error: "Price must be between £1 and £50,000." }, { status: 400 });
    patch.price_pence = p;
    patch.original_price_pence = p < g.price_pence ? Math.max(g.price_pence, g.original_price_pence ?? 0) : null;
  }
  if (b.quantity !== undefined) {
    const q = Math.round(Number(b.quantity));
    if (!Number.isFinite(q) || q < 0 || q > 999) return NextResponse.json({ error: "Quantity must be 0–999." }, { status: 400 });
    patch.quantity = q;
  }
  if (b.status !== undefined) {
    if (!["active", "paused", "deleted"].includes(b.status)) return NextResponse.json({ error: "Unknown status." }, { status: 400 });
    patch.status = b.status;
  }
  const { error } = await admin.from("marketplace_listings").update(patch).eq("id", id).eq("seller_id", user.id);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  if (typeof patch.price_pence === "number" && patch.price_pence < g.price_pence) await alertPriceDrop({ id, title: g.title, seller_id: g.seller_id }, g.price_pence, patch.price_pence).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
