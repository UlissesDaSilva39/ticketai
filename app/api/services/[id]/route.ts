import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateListing } from "@/lib/services/validate";
import { badgesFor, responseHours, sellersById } from "@/lib/services/server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

async function me() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

// GET /api/services/<id>: full listing, seller, reviews and booked/blocked dates.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const user = await me();
  const admin = createAdminClient();
  const { data: l } = await admin.from("service_listings").select("*").eq("id", id).maybeSingle();
  if (!l || l.status === "deleted" || (l.status !== "active" && l.seller_id !== user?.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const today = new Date().toISOString().slice(0, 10);
  const [sellers, reviews, days] = await Promise.all([
    sellersById([l.seller_id]),
    admin.from("service_reviews").select("id, rating, body, reply, created_at, buyer_id").eq("seller_id", l.seller_id).order("created_at", { ascending: false }).limit(20),
    admin.from("service_availability").select("day").eq("seller_id", l.seller_id).gte("day", today).limit(400),
  ]);
  const [buyers, speed] = await Promise.all([sellersById((reviews.data ?? []).map((r) => r.buyer_id)), responseHours([l.seller_id])]);
  return NextResponse.json({
    listing: { ...l, rating_avg: Number(l.rating_avg), badges: badgesFor(l, speed.get(l.seller_id)) },
    responseHours: speed.get(l.seller_id) ?? null,
    seller: sellers.get(l.seller_id) ?? null,
    isOwner: user?.id === l.seller_id,
    signedIn: !!user,
    unavailable: (days.data ?? []).map((d) => d.day),
    reviews: (reviews.data ?? []).map((r) => ({ id: r.id, rating: r.rating, body: r.body, reply: r.reply, createdAt: r.created_at, buyer: buyers.get(r.buyer_id)?.name ?? "GRID member" })),
  });
}

// PATCH /api/services/<id>: owner edits the listing, or { status: "active" | "paused" }.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const { data: l } = await admin.from("service_listings").select("seller_id, status").eq("id", id).maybeSingle();
  if (!l || l.seller_id !== user.id || l.status === "deleted") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  if (b.status === "active" || b.status === "paused") {
    await admin.from("service_listings").update({ status: b.status, updated_at: new Date().toISOString() }).eq("id", id);
    return NextResponse.json({ ok: true });
  }
  const v = validateListing(b);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { error } = await admin.from("service_listings").update({ ...v.row, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE /api/services/<id>: hides the listing for good (orders and reviews are kept).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const { data } = await admin.from("service_listings").update({ status: "deleted" }).eq("id", id).eq("seller_id", user.id).select("id").maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
