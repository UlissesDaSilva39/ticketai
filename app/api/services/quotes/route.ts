import { NextRequest, NextResponse } from "next/server";
import { dbFailure } from "@/lib/security/api-error";
import { OWN_ACCOUNT_INACTIVE, hasLogin, inactiveAccount, nameOf } from "@/lib/security/accounts";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { maskContacts } from "@/lib/services/catalog";
import { sellersById } from "@/lib/services/server";
import { notifyServer } from "@/lib/notify-server";

export const dynamic = "force-dynamic";

async function me() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

// GET /api/services/quotes: quotes I asked for and quotes asked of me.
export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const cols = "id, listing_id, seller_id, buyer_id, brief, event_date, hours, price_pence, delivery_days, seller_note, status, created_at, offered_at";
  const [asSeller, asBuyer] = await Promise.all([
    admin.from("service_quotes").select(cols).eq("seller_id", user.id).order("created_at", { ascending: false }).limit(100),
    admin.from("service_quotes").select(cols).eq("buyer_id", user.id).order("created_at", { ascending: false }).limit(100),
  ]);
  if (asSeller.error) return NextResponse.json({ received: [], sent: [], setupPending: true });
  const ids = [...(asSeller.data ?? []).map((q) => q.buyer_id), ...(asBuyer.data ?? []).map((q) => q.seller_id)];
  const people = await sellersById(ids);
  const lids = [...new Set([...(asSeller.data ?? []), ...(asBuyer.data ?? [])].map((q) => q.listing_id))];
  const { data: ls } = lids.length ? await admin.from("service_listings").select("id, title").in("id", lids) : { data: [] as { id: string; title: string }[] };
  const title = new Map((ls ?? []).map((l) => [l.id, l.title]));
  return NextResponse.json({
    received: (asSeller.data ?? []).map((q) => ({ ...q, listingTitle: title.get(q.listing_id) ?? "", other: people.get(q.buyer_id)?.name ?? "GRID member" })),
    sent: (asBuyer.data ?? []).map((q) => ({ ...q, listingTitle: title.get(q.listing_id) ?? "", other: people.get(q.seller_id)?.name ?? "GRID member" })),
  });
}

// POST /api/services/quotes { listingId, brief, eventDate, hours }: ask for a custom price.
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Please log in to ask for a quote.", code: "login" }, { status: 401 });
  if (!rateLimit(`svc-quote:${user.id}`, 10, 60 * 60 * 1000).ok) return NextResponse.json({ error: "You've asked for a lot of quotes. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const { data: l } = await admin.from("service_listings").select("id, seller_id, status, title").eq("id", String(b.listingId ?? "")).maybeSingle();
  if (!l || l.status !== "active") return NextResponse.json({ error: "This service isn't available." }, { status: 404 });
  if (l.seller_id === user.id) return NextResponse.json({ error: "You can't quote yourself." }, { status: 400 });
  if (!(await hasLogin(user.id))) return NextResponse.json({ error: OWN_ACCOUNT_INACTIVE }, { status: 409 });
  if (!(await hasLogin(l.seller_id))) return NextResponse.json({ error: inactiveAccount(await nameOf(l.seller_id), "quote requests") }, { status: 409 });
  const raw = typeof b.brief === "string" ? b.brief.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, 3000) : "";
  if (raw.length < 10) return NextResponse.json({ error: "Describe what you need (at least 10 characters)." }, { status: 400 });
  // Contact details are hidden until an order is paid, to protect both sides from off-platform scams.
  const { text: brief, masked } = maskContacts(raw);
  const eventDate = typeof b.eventDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.eventDate) ? b.eventDate : null;
  const hours = Number(b.hours) >= 1 && Number(b.hours) <= 24 ? Math.round(Number(b.hours)) : null;
  const { data, error } = await admin.from("service_quotes").insert({ listing_id: l.id, seller_id: l.seller_id, buyer_id: user.id, brief, event_date: eventDate, hours }).select("id").single();
  if (error || !data) { const f = dbFailure(error, "POST /api/services/quotes", "Couldn't send the request. Please try again."); return NextResponse.json({ error: f.message }, { status: f.status }); }
  await notifyServer({ userId: l.seller_id, type: "messages", title: `Quote request: ${l.title}`, body: brief.slice(0, 100), href: "/services/dashboard?tab=quotes" }).catch(() => undefined);
  return NextResponse.json({ id: data.id, masked });
}
