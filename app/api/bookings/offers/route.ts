import { NextRequest, NextResponse } from "next/server";
import { dbFailure } from "@/lib/security/api-error";
import { OWN_ACCOUNT_INACTIVE, hasLogin, inactiveAccount, nameOf } from "@/lib/security/accounts";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser, logOrg, orgFor, UUID } from "@/lib/orgs/server";
import { can } from "@/lib/orgs/core";
import { budgetUse, gbp, needsApproval, wouldGoOver } from "@/lib/orgs/spend";
import { deciders, limitsFor, monthSpend, names, settingsFor } from "@/lib/orgs/admin-server";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { notifyServer } from "@/lib/notify-server";
import { entitlement } from "@/lib/entitlements/server";
import { OFFER_LABEL, allowed, effectiveStatus, niceDate, quote, trackerSteps, validateOffer, type Offer, type OfferAction } from "@/lib/bookings/core";
import { OFFER_COLS, displayName, sendOffer } from "@/lib/bookings/server";

export const dynamic = "force-dynamic";
const ACTIONS: OfferAction[] = ["accept", "decline", "counter", "withdraw", "accept_counter", "decline_counter", "pay"];

// GET /api/bookings/offers : offers you received (artist), offers you sent, and your team's offers if you're an admin.
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const admin = createAdminClient();
  const { data: mine } = await admin.from("org_members").select("org_id, role").eq("user_id", user.id).eq("status", "active");
  const adminOrgs = (mine ?? []).filter((m) => m.role === "owner" || m.role === "admin").map((m) => m.org_id as string);
  const [rec, sent, team] = await Promise.all([
    admin.from("booking_offers").select(OFFER_COLS).eq("artist_id", user.id).neq("status", "awaiting_approval").order("created_at", { ascending: false }).limit(100),
    admin.from("booking_offers").select(OFFER_COLS).eq("sender_id", user.id).order("created_at", { ascending: false }).limit(100),
    adminOrgs.length ? admin.from("booking_offers").select(OFFER_COLS).in("org_id", adminOrgs).neq("sender_id", user.id).order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
  ]);
  const all = [...(rec.data ?? []), ...(sent.data ?? []), ...(team.data ?? [])] as Offer[];
  const orderIds = [...new Set(all.map((o) => o.order_id).filter(Boolean))] as string[];
  const orgIds = [...new Set(all.map((o) => o.org_id).filter(Boolean))] as string[];
  const [orders, orgs, who, profs] = await Promise.all([
    orderIds.length ? admin.from("service_orders").select("id, status, total_pence, deposit_pence, paid_pence, seller_fee_pence, price_pence").in("id", orderIds) : Promise.resolve({ data: [] }),
    orgIds.length ? admin.from("orgs").select("id, name").in("id", orgIds) : Promise.resolve({ data: [] }),
    names(all.flatMap((o) => [o.sender_id, o.artist_id])),
    admin.from("profiles").select("id, username, avatar_url").in("id", [...new Set(all.flatMap((o) => [o.sender_id, o.artist_id]))].concat(user.id)),
  ]);
  const ord = new Map((orders.data ?? []).map((o) => [o.id as string, o]));
  const orgName = new Map((orgs.data ?? []).map((o) => [o.id as string, o.name as string]));
  const prof = new Map((profs.data ?? []).map((p) => [p.id as string, p]));
  const rate = Number(await entitlement(user.id, "seller_fee_rate").catch(() => 0.1));
  const view = (o: Offer) => {
    const order = o.order_id ? ord.get(o.order_id) : null;
    const artist = who.get(o.artist_id) ?? "the artist";
    const fee = o.status === "countered" && o.counter_fee_pence ? o.counter_fee_pence : o.fee_pence;
    const q = quote(o.fee_pence, o.artist_id === user.id ? rate : 0.1, o.event_date);
    return {
      ...o, status: effectiveStatus(o), label: OFFER_LABEL[effectiveStatus(o)],
      artist: { id: o.artist_id, name: artist, username: (prof.get(o.artist_id)?.username as string) ?? null, avatar: (prof.get(o.artist_id)?.avatar_url as string) ?? null },
      sender: { id: o.sender_id, name: who.get(o.sender_id) ?? "Someone", org: o.org_id ? orgName.get(o.org_id) ?? null : null },
      quote: q, counterQuote: o.counter_fee_pence ? quote(o.counter_fee_pence, 0.1, o.event_date) : null, showFee: fee,
      order: order ? { id: order.id, status: order.status, total: order.total_pence, deposit: order.deposit_pence, paid: order.paid_pence } : null,
      steps: trackerSteps(o, (order?.status as string) ?? null, artist.split(" ")[0]),
      can: ACTIONS.filter((a) => allowed(o, user.id, a) && (a !== "pay" || order?.status === "pending_payment")),
    };
  };
  const seen = new Set<string>();
  const uniq = (list: Offer[]) => list.filter((o) => !seen.has(o.id) && seen.add(o.id));
  return NextResponse.json({
    me: user.id,
    received: uniq((rec.data ?? []) as Offer[]).map(view),
    sent: uniq((sent.data ?? []) as Offer[]).map(view),
    team: uniq((team.data ?? []) as Offer[]).map(view),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

// POST /api/bookings/offers { artistId, orgId?, event_date, set_start, set_end, venue, capacity, fee, message }
// Sends a booking offer. For a team member over their limit (or the team's budget) it waits for an admin first.
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (typeof b.artistId !== "string" || !UUID.test(b.artistId)) return NextResponse.json({ error: "Pick an artist." }, { status: 400 });
  if (b.artistId === user.id) return NextResponse.json({ error: "You can't book yourself." }, { status: 400 });
  const v = validateOffer(b);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const admin = createAdminClient();
  const { data: artist } = await admin.from("profiles").select("id").eq("id", b.artistId).maybeSingle();
  if (!artist) return NextResponse.json({ error: "That artist isn't on GRID." }, { status: 404 });
  if (!(await hasLogin(user.id))) return NextResponse.json({ error: OWN_ACCOUNT_INACTIVE }, { status: 409 });
  if (!(await hasLogin(b.artistId))) return NextResponse.json({ error: inactiveAccount(await nameOf(b.artistId), "booking offers") }, { status: 409 });
  if ((await hiddenUserIds(user.id)).includes(b.artistId)) return NextResponse.json({ error: "You can't send this to them." }, { status: 403 });
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await admin.from("booking_offers").select("id", { count: "exact", head: true }).eq("sender_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= 20) return NextResponse.json({ error: "You've sent a lot of offers today. Try again tomorrow." }, { status: 429 });
  const { data: dup } = await admin.from("booking_offers").select("id, status").eq("sender_id", user.id).eq("artist_id", b.artistId).eq("event_date", v.value.event_date).in("status", ["awaiting_approval", "sent", "countered", "accepted"]).limit(1);
  if (dup?.length) return NextResponse.json({ error: "You already have an offer with this artist for that date.", offerId: dup[0].id }, { status: 409 });

  let org: Awaited<ReturnType<typeof orgFor>> = null;
  if (b.orgId) {
    org = typeof b.orgId === "string" ? await orgFor(b.orgId, user.id) : null;
    if (!org) return NextResponse.json({ error: "You're not on that team." }, { status: 403 });
    if (!can(org.role, "edit")) return NextResponse.json({ error: "Viewers can't send offers for the team." }, { status: 403 });
  }
  const q = quote(v.value.fee_pence, 0.1, v.value.event_date);
  const artistName = await displayName(b.artistId);
  const now = new Date().toISOString();
  let status: "awaiting_approval" | "sent" = "sent";
  let requestId: string | null = null;
  if (org) {
    const s = await settingsFor(org.org.id);
    const limit = (await limitsFor(org.org.id, s))(user.id, org.role);
    const used = budgetUse(await monthSpend(org.org.id), s.monthly_budget_pence);
    const ask = needsApproval(org.role, "booking", q.total, limit, s) || (!can(org.role, "manage_team") && wouldGoOver(used.spent, q.total, s.monthly_budget_pence));
    const title = `Booking offer: ${artistName}, ${niceDate(v.value.event_date)}`.slice(0, 140);
    const { data: r } = await admin.from("org_spend_requests").insert({
      org_id: org.org.id, requester_id: user.id, kind: "booking", title, amount_pence: q.total, needed_by: v.value.event_date, note: v.value.message?.slice(0, 1000) ?? null,
      status: ask ? "waiting" : "approved", auto_approved: !ask, decided_by: ask ? null : user.id, decided_at: ask ? null : now, created_at: now,
    }).select("id").single();
    if (!r) return NextResponse.json({ error: "Couldn't save the offer." }, { status: 500 });
    requestId = r.id as string;
    await logOrg(org.org.id, user.id, ask ? "spend.request" : "spend.auto", null, { title, amount_pence: q.total, kind: "booking", request_id: r.id });
    if (ask) {
      status = "awaiting_approval";
      const who = await deciders(org.org.id, user.id);
      await Promise.all(who.map((u) => notifyServer({ userId: u, type: "messages", title: `Approval needed in ${org!.org.name}`, body: `${title} · ${gbp(q.total)}`, href: `/business/admin?org=${org!.org.slug}&tab=approvals` })));
    }
  }
  const { data: o, error } = await admin.from("booking_offers").insert({
    sender_id: user.id, artist_id: b.artistId, org_id: org?.org.id ?? null, ...v.value, status, agreed: false, spend_request_id: requestId, created_at: now, updated_at: now,
  }).select(OFFER_COLS).single<Offer>();
  if (error || !o) { const f = dbFailure(error, "POST /api/bookings/offers", "Couldn't send the offer. Please try again.", { artist_id: inactiveAccount(artistName, "booking offers"), sender_id: OWN_ACCOUNT_INACTIVE }); return NextResponse.json({ error: f.message }, { status: f.status }); }
  if (status === "sent") await sendOffer(o, req.headers.get("origin") ?? new URL(req.url).origin);
  return NextResponse.json({ ok: true, id: o.id, status, quote: q });
}
