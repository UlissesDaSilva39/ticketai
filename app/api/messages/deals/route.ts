import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { displayName } from "@/lib/live/server";
import { gbp } from "@/lib/services/catalog";
import { dealStage, isOpenDeal, type DealStage } from "@/lib/messages/commerce";

export const dynamic = "force-dynamic";

const LABEL: Record<DealStage, string> = { requested: "Booking request", offered: "Booking offer", awaiting_payment: "Awaiting payment", paid: "Booked", done: "Completed", closed: "Closed" };

// GET /api/messages/deals: open bookings with each person (for the inbox "Deals" filter and badges),
// and offers waiting for me to accept (for the "For you" panel).
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const { data: qs, error } = await admin.from("service_quotes").select("id, listing_id, seller_id, buyer_id, price_pence, status, offered_at, created_at").or(`seller_id.eq.${user.id},buyer_id.eq.${user.id}`).order("created_at", { ascending: false }).limit(200);
  if (error) return NextResponse.json({ byUser: {}, waiting: [] }, { headers: { "cache-control": "no-store" } });
  const quotes = qs ?? [];
  const ids = quotes.map((q) => q.id);
  const [{ data: orders }, { data: ls }] = await Promise.all([
    ids.length ? admin.from("service_orders").select("quote_id, status").in("quote_id", ids) : Promise.resolve({ data: [] as { quote_id: string; status: string }[] }),
    quotes.length ? admin.from("service_listings").select("id, title").in("id", [...new Set(quotes.map((q) => q.listing_id))]) : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ]);
  const orderOf = new Map((orders ?? []).map((o) => [o.quote_id, o.status]));
  const title = new Map((ls ?? []).map((l) => [l.id, l.title]));
  const byUser: Record<string, { label: string; pence: number | null; stage: DealStage; quoteId: string }> = {};
  const waiting: { quoteId: string; title: string; pence: number; sellerId: string }[] = [];
  for (const q of quotes) {
    const expired = q.status === "offered" && !!q.offered_at && Date.now() - Date.parse(q.offered_at) > 14 * 86400000;
    const stage = expired ? "closed" : dealStage(q.status, orderOf.get(q.id) ?? null);
    if (!isOpenDeal(stage)) continue;
    const other = q.seller_id === user.id ? q.buyer_id : q.seller_id;
    if (!byUser[other]) byUser[other] = { label: `${LABEL[stage]}${q.price_pence ? ` · ${gbp(q.price_pence)}` : ""}`, pence: q.price_pence, stage, quoteId: q.id };
    if (stage === "offered" && q.buyer_id === user.id && q.price_pence) waiting.push({ quoteId: q.id, title: title.get(q.listing_id) ?? "GRID Service", pence: q.price_pence, sellerId: q.seller_id });
  }
  // Link each waiting offer to the chat with that seller.
  const sellers = [...new Set(waiting.map((w) => w.sellerId))];
  const [{ data: convs }, { data: people }] = await Promise.all([
    sellers.length ? admin.from("conversations").select("id, participant_a, participant_b").or(`participant_a.eq.${user.id},participant_b.eq.${user.id}`).limit(500) : Promise.resolve({ data: [] as { id: string; participant_a: string; participant_b: string }[] }),
    sellers.length ? admin.from("profiles").select("id, full_name, username").in("id", sellers) : Promise.resolve({ data: [] as { id: string; full_name: string | null; username: string | null }[] }),
  ]);
  const chatWith = (uid: string) => (convs ?? []).find((c) => c.participant_a === uid || c.participant_b === uid)?.id ?? null;
  return NextResponse.json(
    {
      byUser,
      waiting: waiting.slice(0, 3).map((w) => ({ quoteId: w.quoteId, title: w.title, pence: w.pence, seller: displayName((people ?? []).find((p) => p.id === w.sellerId)), href: chatWith(w.sellerId) ? `/messages/${chatWith(w.sellerId)}` : `/services/dashboard?tab=quotes&quote=${w.quoteId}` })),
    },
    { headers: { "cache-control": "no-store" } }
  );
}
