// Server-only: booking offers — sending, team approval, accepting into a GRID
// held-payment booking (service_orders), and the chat message that goes with it.
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import { priceOrder, type Order } from "@/lib/services/orders";
import { gbp } from "@/lib/orgs/spend";
import { OFFER_DAYS, niceDate, setHours, type Offer } from "./core";

export const OFFER_COLS = "id, sender_id, artist_id, org_id, event_date, set_start, set_end, venue, capacity, fee_pence, message, status, agreed, counter_fee_pence, counter_note, decline_note, spend_request_id, order_id, conversation_id, expires_at, responded_at, created_at";

export async function displayName(id: string) {
  const { data } = await createAdminClient().from("profiles").select("full_name, username").eq("id", id).maybeSingle();
  return (data?.full_name && !String(data.full_name).includes("@") ? data.full_name : data?.username ?? "Someone") as string;
}

/** The two people's conversation, created if needed (booking offers don't count toward the weekly new-chat limit). */
export async function conversationFor(a: string, b: string): Promise<string | null> {
  const admin = createAdminClient();
  const [p, q] = a < b ? [a, b] : [b, a];
  const { data: existing } = await admin.from("conversations").select("id").eq("participant_a", p).eq("participant_b", q).maybeSingle();
  if (existing) return existing.id as string;
  const { data } = await admin.from("conversations").insert({ participant_a: p, participant_b: q, started_by: a }).select("id").maybeSingle();
  return (data?.id as string) ?? null;
}

export async function postMessage(conversationId: string | null, senderId: string, body: string) {
  if (!conversationId) return;
  const admin = createAdminClient();
  const { error } = await admin.from("messages").insert({ conversation_id: conversationId, sender_id: senderId, body });
  if (!error) await admin.from("conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId);
}

async function fromLabel(o: Offer) {
  if (o.org_id) {
    const { data } = await createAdminClient().from("orgs").select("name").eq("id", o.org_id).maybeSingle();
    if (data?.name) return data.name as string;
  }
  return displayName(o.sender_id);
}

/** Sends the offer to the artist: message in their chat, notification, 5 days to answer (never past the gig). */
export async function sendOffer(o: Offer, origin: string) {
  const admin = createAdminClient();
  const conv = await conversationFor(o.sender_id, o.artist_id);
  const gig = Date.parse(`${o.event_date}T00:00:00Z`);
  const expires = new Date(Math.min(Date.now() + OFFER_DAYS * 864e5, gig)).toISOString();
  const { data } = await admin.from("booking_offers").update({ status: "sent", conversation_id: conv, expires_at: expires, updated_at: new Date().toISOString() })
    .eq("id", o.id).in("status", ["awaiting_approval", "sent"]).select("id");
  if (!data?.length) return false;
  const who = await fromLabel(o);
  const times = o.set_start ? ` · ${o.set_start}${o.set_end ? `–${o.set_end}` : ""}` : "";
  await postMessage(conv, o.sender_id, `📅 Booking offer from ${who}: ${niceDate(o.event_date)}${times} · ${o.venue} · ${gbp(o.fee_pence)}\nAccept, suggest another fee or decline: ${origin}/bookings?offer=${o.id}`);
  await notifyServer({ userId: o.artist_id, type: "messages", title: `Booking offer: ${gbp(o.fee_pence)} from ${who}`, body: `${niceDate(o.event_date)} · ${o.venue}`, href: `/bookings?offer=${o.id}` }).catch(() => undefined);
  return true;
}

/** Turns an agreed offer into a GRID held-payment booking the business pays for. */
export async function createOrder(o: Offer, feePence: number): Promise<Order | null> {
  const admin = createAdminClient();
  const m = await priceOrder({ sellerId: o.artist_id, basePence: feePence, addons: [], kind: "onsite", eventDate: o.event_date });
  const artist = await displayName(o.artist_id);
  const times = o.set_start ? `Set ${o.set_start}${o.set_end ? `–${o.set_end}` : ""}. ` : "";
  const { data: order, error } = await admin.from("service_orders").insert({
    listing_id: null, quote_id: null, seller_id: o.artist_id, buyer_id: o.sender_id, kind: "onsite",
    title: `Booking: ${artist} at ${o.venue}`.slice(0, 160), brief: `${times}${o.capacity ? `${o.capacity} cap. ` : ""}${o.message ?? ""}`.trim().slice(0, 3000) || null,
    addons: [], price_pence: m.price, buyer_fee_pence: m.fee, seller_fee_pence: m.sellerFee, total_pence: m.total, deposit_pence: m.deposit, balance_pence: m.balance,
    paid_pence: 0, refunded_pence: 0, seller_earn_pence: 0, revisions_allowed: 0, revisions_used: 0, delivery_days: null,
    event_date: o.event_date, event_time: o.set_start ? `${o.set_start}${o.set_end ? `–${o.set_end}` : ""}` : null, venue: o.venue, hours: setHours(o.set_start, o.set_end),
    cancellation: "flexible", status: "pending_payment", released: false, payment_intents: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).select("*").single<Order>();
  if (error || !order) { console.error("[booking order]", error?.message); return null; }
  await admin.from("service_order_events").insert({ order_id: order.id, actor_id: o.artist_id, kind: "created", body: `Booking offer accepted at ${gbp(feePence)}.` });
  return order;
}

/** Accepts at the given fee: creates the booking and tells the business to pay the deposit. */
export async function acceptOffer(o: Offer, feePence: number, actorId: string) {
  const admin = createAdminClient();
  const { data: claimed } = await admin.from("booking_offers").update({ status: "accepted", agreed: true, fee_pence: feePence, responded_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", o.id).eq("status", o.status).select("id");
  if (!claimed?.length) return { error: "This offer has already been answered." as const };
  const order = await createOrder({ ...o, fee_pence: feePence }, feePence);
  if (!order) {
    await admin.from("booking_offers").update({ status: o.status, agreed: o.agreed, fee_pence: o.fee_pence }).eq("id", o.id);
    return { error: "Couldn't create the booking. Please try again." as const };
  }
  await admin.from("booking_offers").update({ order_id: order.id }).eq("id", o.id);
  const artist = await displayName(o.artist_id);
  const payer = o.sender_id;
  const pay = order.deposit_pence < order.total_pence ? `Pay the ${gbp(order.deposit_pence)} deposit` : `Pay ${gbp(order.total_pence)}`;
  if (actorId === o.artist_id) await postMessage(o.conversation_id, o.artist_id, `✅ I've accepted your booking offer for ${niceDate(o.event_date)} at ${gbp(feePence)}.`);
  await notifyServer({ userId: payer, type: "service_order", title: `${artist} accepted: ${niceDate(o.event_date)}`, body: `${pay} within 24 hours to lock in the date. GRID holds the money until after the gig.`, href: `/bookings?offer=${o.id}` }).catch(() => undefined);
  if (actorId !== o.artist_id) await notifyServer({ userId: o.artist_id, type: "service_order", title: `Booking agreed: ${niceDate(o.event_date)} at ${gbp(feePence)}`, body: "We'll tell you when the deposit is paid.", href: `/bookings?offer=${o.id}` }).catch(() => undefined);
  return { order };
}

/** Called when an admin decides a spend request: sends (or books) the linked offer, or tells the sender it wasn't approved. */
export async function onSpendDecision(requestId: string, approved: boolean, origin: string, withdrawn = false) {
  const admin = createAdminClient();
  const { data } = await admin.from("booking_offers").select(OFFER_COLS).eq("spend_request_id", requestId).eq("status", "awaiting_approval").maybeSingle<Offer>();
  if (!data) return;
  if (!approved) {
    await admin.from("booking_offers").update({ status: withdrawn ? "withdrawn" : "not_approved", updated_at: new Date().toISOString() }).eq("id", data.id).eq("status", "awaiting_approval");
    return;
  }
  if (data.agreed) await acceptOffer(data, data.fee_pence, data.sender_id);
  else await sendOffer(data, origin);
}
