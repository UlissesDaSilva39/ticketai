import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buyerFee } from "@/lib/services/catalog";
import { displayName } from "@/lib/live/server";
import { dealStage } from "@/lib/messages/commerce";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

// GET /api/messages/booking/<quoteId>: the live booking card in a chat (the two people in it only).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const { data: q } = await admin.from("service_quotes").select("id, listing_id, seller_id, buyer_id, brief, event_date, price_pence, delivery_days, seller_note, status, offered_at").eq("id", id).maybeSingle();
  if (!q || (q.seller_id !== user.id && q.buyer_id !== user.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [{ data: l }, { data: o }, { data: people }] = await Promise.all([
    admin.from("service_listings").select("title, mode").eq("id", q.listing_id).maybeSingle(),
    admin.from("service_orders").select("id, status, total_pence").eq("quote_id", q.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("profiles").select("id, full_name, username").in("id", [q.seller_id, q.buyer_id]),
  ]);
  const name = (uid: string) => displayName((people ?? []).find((p) => p.id === uid));
  const expired = q.status === "offered" && !!q.offered_at && Date.now() - Date.parse(q.offered_at) > 14 * 86400000;
  return NextResponse.json(
    {
      id: q.id,
      title: l?.title ?? "GRID Service",
      onsite: !!q.event_date || l?.mode === "onsite",
      brief: q.brief,
      eventDate: q.event_date,
      pricePence: q.price_pence,
      feePence: q.price_pence ? buyerFee(q.price_pence) : null,
      deliveryDays: q.delivery_days,
      note: q.seller_note,
      stage: expired ? "closed" : dealStage(q.status, o?.status ?? null),
      status: expired ? "expired" : q.status,
      iAm: q.seller_id === user.id ? "seller" : "buyer",
      sellerName: name(q.seller_id),
      buyerName: name(q.buyer_id),
      orderId: o?.id ?? null,
      orderStatus: o?.status ?? null,
    },
    { headers: { "cache-control": "no-store" } }
  );
}
