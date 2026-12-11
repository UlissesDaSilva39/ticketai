import { NextRequest, NextResponse } from "next/server";
import { dbFailure } from "@/lib/security/api-error";
import { OWN_ACCOUNT_INACTIVE, hasLogin, inactiveAccount, nameOf } from "@/lib/security/accounts";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { MAX_PRICE_PENCE, MIN_PRICE_PENCE, gbp, maskContacts } from "@/lib/services/catalog";
import { bookingLink } from "@/lib/messages/commerce";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "");

// POST /api/messages/booking { conversationId, mode: "offer" | "request", listingId, brief, pricePounds?, deliveryDays?, eventDate? }
//  offer:   the seller sends a price for one of their GRID Services (a quote, already priced).
//  request: the buyer asks for a price for one of the other person's services.
// Both become a GRID Services quote; accepting it is the normal held-payment checkout.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`msg-booking:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "You've sent a lot of booking requests. Try again later." }, { status: 429 });

  const b = await req.json().catch(() => ({}));
  const mode = b.mode === "offer" ? "offer" : b.mode === "request" ? "request" : null;
  if (!mode || typeof b.conversationId !== "string" || !UUID.test(b.conversationId) || typeof b.listingId !== "string" || !UUID.test(b.listingId)) return NextResponse.json({ error: "Pick a service." }, { status: 400 });

  const admin = createAdminClient();
  const { data: conv } = await admin.from("conversations").select("id, participant_a, participant_b").eq("id", b.conversationId).maybeSingle();
  if (!conv || (conv.participant_a !== user.id && conv.participant_b !== user.id)) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  const other = conv.participant_a === user.id ? conv.participant_b : conv.participant_a;
  if ((await hiddenUserIds(user.id)).includes(other)) return NextResponse.json({ error: "You can't send this to them." }, { status: 403 });

  const { data: l } = await admin.from("service_listings").select("id, seller_id, title, status").eq("id", b.listingId).maybeSingle();
  if (!l || l.status !== "active") return NextResponse.json({ error: "This service isn't available." }, { status: 404 });
  if (mode === "offer" ? l.seller_id !== user.id : l.seller_id !== other) return NextResponse.json({ error: "Pick one of the right services." }, { status: 400 });

  // Both people need a real login account: the booking links to both.
  const what = mode === "offer" ? "booking offers" : "booking requests";
  const [meOk, otherOk] = await Promise.all([hasLogin(user.id), hasLogin(other)]);
  if (!meOk) return NextResponse.json({ error: OWN_ACCOUNT_INACTIVE }, { status: 409 });
  const otherName = await nameOf(other);
  if (!otherOk) return NextResponse.json({ error: inactiveAccount(otherName, what) }, { status: 409 });

  const raw = clean(b.brief, 3000);
  if (raw.length < 10) return NextResponse.json({ error: "Describe the job (at least 10 characters)." }, { status: 400 });
  // Contact details stay hidden until an order is paid (protects both sides from off-platform scams).
  const brief = maskContacts(raw).text;
  const eventDate = typeof b.eventDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.eventDate) && Date.parse(b.eventDate) > Date.now() ? b.eventDate : null;
  if (b.eventDate && !eventDate) return NextResponse.json({ error: "Pick a date in the future (or leave it empty for remote work)." }, { status: 400 });

  let price: number | null = null;
  let days: number | null = null;
  if (mode === "offer") {
    price = Math.round(Number(b.pricePounds) * 100);
    if (!(price >= MIN_PRICE_PENCE && price <= MAX_PRICE_PENCE)) return NextResponse.json({ error: `Price must be between £${MIN_PRICE_PENCE / 100} and £${(MAX_PRICE_PENCE / 100).toLocaleString("en-GB")}.` }, { status: 400 });
    days = b.deliveryDays ? Math.round(Number(b.deliveryDays)) : null;
    if (days !== null && !(days >= 1 && days <= 90)) return NextResponse.json({ error: "Delivery must be 1 to 90 days." }, { status: 400 });
  }

  const sellerId = mode === "offer" ? user.id : other;
  const buyerId = mode === "offer" ? other : user.id;
  const { data: q, error } = await admin
    .from("service_quotes")
    .insert({ listing_id: l.id, seller_id: sellerId, buyer_id: buyerId, brief, event_date: eventDate, price_pence: price, delivery_days: days, status: mode === "offer" ? "offered" : "requested", offered_at: mode === "offer" ? new Date().toISOString() : null })
    .select("id")
    .single();
  if (error || !q) { const f = dbFailure(error, "POST /api/messages/booking quote", "Couldn't send the booking. Please try again.", { buyer_id: mode === "offer" ? inactiveAccount(otherName, what) : OWN_ACCOUNT_INACTIVE, seller_id: mode === "offer" ? OWN_ACCOUNT_INACTIVE : inactiveAccount(otherName, what), listing_id: "This service was removed. Refresh the page and pick another." }); return NextResponse.json({ error: f.message }, { status: f.status }); }

  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  const body = mode === "offer" ? `📋 Booking offer: ${l.title} · ${gbp(price!)}\n${bookingLink(origin, q.id)}` : `📋 Booking request: ${l.title}\n${bookingLink(origin, q.id)}`;
  const { data: msg, error: mErr } = await supabase.from("messages").insert({ conversation_id: conv.id, sender_id: user.id, body }).select("id, conversation_id, sender_id, body, read_at, created_at").single();
  if (mErr) return NextResponse.json({ error: "The booking was saved but the message couldn't be sent. Find it in Services → Quotes." }, { status: 500 });
  await supabase.from("conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conv.id);
  await notifyServer({ userId: other, type: "message", title: mode === "offer" ? `Booking offer: ${l.title} · ${gbp(price!)}` : `Booking request: ${l.title}`, body: brief.slice(0, 120), href: `/messages/${conv.id}` }).catch(() => undefined);
  return NextResponse.json({ quoteId: q.id, message: msg });
}
