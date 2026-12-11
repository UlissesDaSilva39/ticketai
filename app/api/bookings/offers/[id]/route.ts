import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser, logOrg, orgFor, UUID } from "@/lib/orgs/server";
import { can } from "@/lib/orgs/core";
import { budgetUse, gbp, needsApproval, wouldGoOver } from "@/lib/orgs/spend";
import { deciders, limitsFor, monthSpend, settingsFor } from "@/lib/orgs/admin-server";
import { notifyServer } from "@/lib/notify-server";
import { checkoutFor, type Order } from "@/lib/services/orders";
import { MAX_PRICE_PENCE, MIN_PRICE_PENCE } from "@/lib/services/catalog";
import { OFFER_DAYS, allowed, niceDate, quote, type Offer, type OfferAction } from "@/lib/bookings/core";
import { OFFER_COLS, acceptOffer, displayName, postMessage } from "@/lib/bookings/server";

export const dynamic = "force-dynamic";
const ACTIONS: OfferAction[] = ["accept", "decline", "counter", "withdraw", "accept_counter", "decline_counter", "pay"];
const note = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 500) || null : null);

// PATCH /api/bookings/offers/<id> { action, fee?, note? }
//  artist:   accept | decline | counter (fee, note)
//  business: withdraw | accept_counter | decline_counter | pay (returns a Stripe Checkout link)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const action = b.action as OfferAction;
  if (!ACTIONS.includes(action)) return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const admin = createAdminClient();
  const { data: o } = await admin.from("booking_offers").select(OFFER_COLS).eq("id", id).maybeSingle<Offer>();
  if (!o || (o.sender_id !== user.id && o.artist_id !== user.id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!allowed(o, user.id, action)) return NextResponse.json({ error: "This offer can't be changed like that any more." }, { status: 409 });
  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  const nowIso = new Date().toISOString();
  const set = (patch: Record<string, unknown>) => admin.from("booking_offers").update({ ...patch, updated_at: nowIso }).eq("id", o.id).eq("status", o.status).select("id");
  const artist = await displayName(o.artist_id);
  const sender = await displayName(o.sender_id);

  switch (action) {
    case "accept": {
      const r = await acceptOffer(o, o.fee_pence, user.id);
      if ("error" in r) return NextResponse.json({ error: r.error }, { status: 409 });
      return NextResponse.json({ ok: true, status: "accepted" });
    }
    case "decline": {
      const n = note(b.note);
      const { data } = await set({ status: "declined", decline_note: n, responded_at: nowIso });
      if (!data?.length) return NextResponse.json({ error: "This offer has already been answered." }, { status: 409 });
      await postMessage(o.conversation_id, o.artist_id, `Thanks for the offer for ${niceDate(o.event_date)}, but I can't do it.${n ? ` ${n}` : ""}`);
      await notifyServer({ userId: o.sender_id, type: "messages", title: `${artist} declined ${niceDate(o.event_date)}`, body: n, href: `/bookings?offer=${o.id}` }).catch(() => undefined);
      return NextResponse.json({ ok: true, status: "declined" });
    }
    case "counter": {
      const fee = Math.round(Number(String(b.fee ?? "").replace(/[£,\s]/g, "")) * 100);
      if (!(fee >= MIN_PRICE_PENCE && fee <= MAX_PRICE_PENCE)) return NextResponse.json({ error: `Suggest a fee between £${MIN_PRICE_PENCE / 100} and £${(MAX_PRICE_PENCE / 100).toLocaleString("en-GB")}.` }, { status: 400 });
      if (fee === o.fee_pence) return NextResponse.json({ error: "That's the fee they offered: accept it instead." }, { status: 400 });
      const n = note(b.note);
      const expires = new Date(Math.min(Date.now() + OFFER_DAYS * 864e5, Date.parse(`${o.event_date}T00:00:00Z`))).toISOString();
      const { data } = await set({ status: "countered", counter_fee_pence: fee, counter_note: n, expires_at: expires, responded_at: nowIso });
      if (!data?.length) return NextResponse.json({ error: "This offer has already been answered." }, { status: 409 });
      await postMessage(o.conversation_id, o.artist_id, `I'd love to do ${niceDate(o.event_date)}. Could you do ${gbp(fee)}?${n ? ` ${n}` : ""}\n${origin}/bookings?offer=${o.id}`);
      await notifyServer({ userId: o.sender_id, type: "messages", title: `${artist} suggested ${gbp(fee)} for ${niceDate(o.event_date)}`, body: n, href: `/bookings?offer=${o.id}` }).catch(() => undefined);
      return NextResponse.json({ ok: true, status: "countered" });
    }
    case "withdraw": {
      const { data } = await set({ status: "withdrawn" });
      if (!data?.length) return NextResponse.json({ error: "This offer has already been answered." }, { status: 409 });
      if (o.spend_request_id) await admin.from("org_spend_requests").update({ status: "cancelled", decided_by: user.id, decided_at: nowIso }).eq("id", o.spend_request_id).eq("status", "waiting");
      if (o.status !== "awaiting_approval") {
        await postMessage(o.conversation_id, o.sender_id, `I've withdrawn the booking offer for ${niceDate(o.event_date)}.`);
        await notifyServer({ userId: o.artist_id, type: "messages", title: `${sender} withdrew the offer for ${niceDate(o.event_date)}`, body: null, href: `/bookings?offer=${o.id}` }).catch(() => undefined);
      }
      return NextResponse.json({ ok: true, status: "withdrawn" });
    }
    case "decline_counter": {
      const { data } = await set({ status: "declined", decline_note: note(b.note) ?? "The business didn't accept the suggested fee." });
      if (!data?.length) return NextResponse.json({ error: "This offer has already been answered." }, { status: 409 });
      await notifyServer({ userId: o.artist_id, type: "messages", title: `${sender} passed on ${gbp(o.counter_fee_pence ?? 0)} for ${niceDate(o.event_date)}`, body: null, href: `/bookings?offer=${o.id}` }).catch(() => undefined);
      return NextResponse.json({ ok: true, status: "declined" });
    }
    case "accept_counter": {
      const fee = o.counter_fee_pence!;
      // A team member taking a higher fee may need an admin's OK again.
      if (o.org_id) {
        const m = await orgFor(o.org_id, user.id);
        if (m) {
          const q = quote(fee, 0.1, o.event_date);
          const s = await settingsFor(o.org_id);
          const limit = (await limitsFor(o.org_id, s))(user.id, m.role);
          const used = budgetUse(await monthSpend(o.org_id), s.monthly_budget_pence);
          const previous = quote(o.fee_pence, 0.1, o.event_date).total;
          const ask = q.total > previous && (needsApproval(m.role, "booking", q.total, limit, s) || (!can(m.role, "manage_team") && wouldGoOver(used.spent - previous, q.total, s.monthly_budget_pence)));
          if (ask) {
            const title = `Booking: ${artist}, ${niceDate(o.event_date)} (new fee)`.slice(0, 140);
            const { data: r } = await admin.from("org_spend_requests").insert({ org_id: o.org_id, requester_id: user.id, kind: "booking", title, amount_pence: q.total, needed_by: o.event_date, note: `${artist} suggested ${gbp(fee)} instead of ${gbp(o.fee_pence)}.`, status: "waiting", auto_approved: false, created_at: nowIso }).select("id").single();
            if (!r) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
            if (o.spend_request_id) await admin.from("org_spend_requests").update({ status: "cancelled", decided_by: user.id, decided_at: nowIso }).eq("id", o.spend_request_id).eq("status", "approved");
            const { data } = await set({ status: "awaiting_approval", agreed: true, fee_pence: fee, spend_request_id: r.id });
            if (!data?.length) return NextResponse.json({ error: "This offer has already been answered." }, { status: 409 });
            await logOrg(o.org_id, user.id, "spend.request", null, { title, amount_pence: q.total, kind: "booking", request_id: r.id });
            const who = await deciders(o.org_id, user.id);
            await Promise.all(who.map((u) => notifyServer({ userId: u, type: "messages", title: `Approval needed in ${m.org.name}`, body: `${title} · ${gbp(q.total)}`, href: `/business/admin?org=${m.org.slug}&tab=approvals` })));
            return NextResponse.json({ ok: true, status: "awaiting_approval" });
          }
        }
      }
      const r = await acceptOffer(o, fee, user.id);
      if ("error" in r) return NextResponse.json({ error: r.error }, { status: 409 });
      if (o.spend_request_id) await admin.from("org_spend_requests").update({ amount_pence: quote(fee, 0.1, o.event_date).total }).eq("id", o.spend_request_id).eq("status", "approved");
      await postMessage(o.conversation_id, o.sender_id, `Deal: ${gbp(fee)} for ${niceDate(o.event_date)}. Paying the deposit now.`);
      return NextResponse.json({ ok: true, status: "accepted" });
    }
    case "pay": {
      const { data: order } = await admin.from("service_orders").select("*").eq("id", o.order_id!).maybeSingle<Order>();
      if (!order) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
      if (order.status === "cancelled") return NextResponse.json({ error: "The 24 hours to pay ran out, so the booking was released. Send a new offer if the date is still free." }, { status: 409 });
      if (order.status !== "pending_payment") return NextResponse.json({ ok: true, paid: true, orderId: order.id });
      const url = await checkoutFor(order, order.deposit_pence < order.total_pence ? "deposit" : "full", origin, user.email);
      return NextResponse.json({ ok: true, url });
    }
  }
}
