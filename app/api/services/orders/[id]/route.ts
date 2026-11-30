import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { AUTO_RELEASE_DAYS, CANCELLATION, SELLER_CONFIRM_HOURS, isCancellation } from "@/lib/services/catalog";
import { addEvent, buyerOwesBalance, checkoutFor, daysUntil, refundOrder, releaseOrder, runServiceJobs, type Order } from "@/lib/services/orders";
import { sellersById } from "@/lib/services/server";
import { notifyServer } from "@/lib/notify-server";

export const dynamic = "force-dynamic";
const BUCKET = "service-files";
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "");
type FileRef = { path: string; name: string; size: number };

async function load(id: string) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Not signed in" }, { status: 401 }) };
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  const { data: o } = await createAdminClient().from("service_orders").select("*").eq("id", id).maybeSingle<Order>();
  // Only the buyer and the seller can see an order (404 for anyone else, so ids can't be probed).
  if (!o || (o.buyer_id !== user.id && o.seller_id !== user.id)) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  return { user, o, role: o.seller_id === user.id ? ("seller" as const) : ("buyer" as const) };
}

/** Files must have been uploaded by this person into this order's folder. */
function ownFiles(raw: unknown, orderId: string, userId: string): FileRef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 10)
    .map((f) => f as FileRef)
    .filter((f) => typeof f?.path === "string" && f.path.startsWith(`orders/${orderId}/${userId}/`) && !f.path.includes(".."))
    .map((f) => ({ path: f.path, name: clean(f.name, 120) || "file", size: Number(f.size) || 0 }));
}

// GET /api/services/orders/<id>: the order and its timeline, with short-lived file links.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await load(id);
  if ("error" in r) return r.error;
  await runServiceJobs(10).catch(() => undefined);
  const admin = createAdminClient();
  const [{ data: o }, { data: events }, { data: review }] = await Promise.all([
    admin.from("service_orders").select("*").eq("id", id).maybeSingle<Order>(),
    admin.from("service_order_events").select("id, actor_id, kind, body, files, created_at").eq("order_id", id).order("created_at", { ascending: true }).limit(300),
    admin.from("service_reviews").select("id, rating, body, reply").eq("order_id", id).maybeSingle(),
  ]);
  if (!o) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const paths = (events ?? []).flatMap((e) => ((e.files as FileRef[]) ?? []).map((f) => f.path));
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await admin.storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }
  const people = await sellersById([o.seller_id, o.buyer_id]);
  return NextResponse.json({
    role: r.role,
    order: { ...o, payment_intents: undefined, deposit_session_id: undefined, balance_session_id: undefined },
    seller: people.get(o.seller_id) ?? null,
    buyer: people.get(o.buyer_id) ?? null,
    review: review ?? null,
    events: (events ?? []).map((e) => ({ ...e, files: ((e.files as FileRef[]) ?? []).map((f) => ({ name: f.name, size: f.size, url: signed.get(f.path) ?? null })) })),
  });
}

// POST /api/services/orders/<id> { action, ... }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await load(id);
  if ("error" in r) return r.error;
  const { user, o, role } = r;
  if (!rateLimit(`svc-order:${user.id}`, 60, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const other = role === "seller" ? o.buyer_id : o.seller_id;
  const now = new Date();
  const set = async (patch: Record<string, unknown>, from: string | string[]) => {
    const froms = Array.isArray(from) ? from : [from];
    const { data } = await admin.from("service_orders").update({ ...patch, updated_at: now.toISOString() }).eq("id", id).in("status", froms).select("id").maybeSingle();
    return !!data;
  };
  const tell = (title: string, body?: string) => notifyServer({ userId: other, type: "messages", title, body: body ?? null, href: `/services/orders/${id}` }).catch(() => undefined);
  const bad = (msg: string, code = 409) => NextResponse.json({ error: msg }, { status: code });

  switch (b.action) {
    case "message": {
      const body = clean(b.body, 4000);
      const files = ownFiles(b.files, id, user.id);
      if (!body && !files.length) return bad("Write a message or attach a file.", 400);
      if (o.status === "pending_payment") return bad("Messages open once the order is paid.");
      await addEvent(id, user.id, "message", body, files);
      await tell(`New message about ${o.title}`, body.slice(0, 100));
      return NextResponse.json({ ok: true });
    }
    case "deliver": {
      if (role !== "seller" || o.kind !== "remote") return bad("Only the seller can deliver.", 403);
      const files = ownFiles(b.files, id, user.id);
      const body = clean(b.body, 4000);
      if (!files.length && !body) return bad("Attach your files or add a note.", 400);
      const ok = await set({ status: "delivered", delivered_at: now.toISOString(), auto_release_at: new Date(now.getTime() + AUTO_RELEASE_DAYS * 86400000).toISOString() }, ["in_progress", "revision"]);
      if (!ok) return bad("This order can't be delivered right now.");
      await addEvent(id, user.id, "delivery", body || "Here's your delivery.", files);
      await tell(`Delivered: ${o.title}`, `Please review within ${AUTO_RELEASE_DAYS} days.`);
      return NextResponse.json({ ok: true });
    }
    case "revision": {
      if (role !== "buyer") return bad("Only the buyer can ask for a revision.", 403);
      if (o.revisions_used >= o.revisions_allowed) return bad("You've used all the revisions in this package. You can still message the seller or approve.");
      const body = clean(b.body, 4000);
      if (body.length < 5) return bad("Tell the seller what to change.", 400);
      const { data } = await admin.from("service_orders").update({ status: "revision", revisions_used: o.revisions_used + 1, auto_release_at: null, updated_at: now.toISOString() }).eq("id", id).eq("status", "delivered").eq("revisions_used", o.revisions_used).select("id").maybeSingle();
      if (!data) return bad("This order can't be revised right now.");
      await addEvent(id, user.id, "revision", body);
      await tell(`Revision requested: ${o.title}`, body.slice(0, 100));
      return NextResponse.json({ ok: true });
    }
    case "approve": {
      if (role !== "buyer") return bad("Only the buyer can approve.", 403);
      if (!["delivered", "performed"].includes(o.status)) return bad("There's nothing to approve yet.");
      const ok = await releaseOrder(o, o.status, "approved", user.id);
      return ok ? NextResponse.json({ ok: true }) : bad("Already done.");
    }
    case "performed": {
      if (role !== "seller" || o.kind !== "onsite") return bad("Only the seller can mark the gig as done.", 403);
      if (daysUntil(o.event_date) > 0) return bad("You can mark it as done on or after the event date.");
      if (buyerOwesBalance(o)) return bad("The buyer hasn't paid the balance yet. Report a problem if they won't pay.");
      const ok = await set({ status: "performed", auto_release_at: new Date(now.getTime() + AUTO_RELEASE_DAYS * 86400000).toISOString() }, "booked");
      if (!ok) return bad("This booking can't be marked as done right now.");
      await addEvent(id, user.id, "performed", clean(b.body, 1000) || "Gig done. Thanks for booking!");
      await tell(`How was it? ${o.title}`, `Approve or report a problem within ${AUTO_RELEASE_DAYS} days.`);
      return NextResponse.json({ ok: true });
    }
    case "pay_balance": {
      if (role !== "buyer" || !buyerOwesBalance(o) || !["booked", "awaiting_balance"].includes(o.status)) return bad("There's no balance to pay.");
      const origin = req.headers.get("origin") ?? new URL(req.url).origin;
      return NextResponse.json({ url: await checkoutFor(o, "balance", origin, user.email) });
    }
    case "decline": {
      // Seller turns down a new on-site booking (within 48 hours) or can't do a remote job before delivering: full refund.
      if (role !== "seller") return bad("Only the seller can decline.", 403);
      const withinWindow = o.kind === "onsite" ? now.getTime() - new Date(o.created_at).getTime() < SELLER_CONFIRM_HOURS * 3600000 : true;
      if (!["in_progress", "booked", "awaiting_balance"].includes(o.status) || !withinWindow) return bad("This order can no longer be declined. Report a problem instead.");
      if (!(await set({ status: "refunded" }, o.status))) return bad("Couldn't decline.");
      const refunded = await refundOrder(o, o.paid_pence, "seller declined");
      if (o.event_date) await admin.from("service_availability").delete().eq("seller_id", o.seller_id).eq("day", o.event_date).eq("order_id", id);
      await addEvent(id, user.id, "declined", `${clean(b.body, 1000) || "The seller can't take this order."} Full refund of £${(refunded / 100).toFixed(2)} issued.`);
      await tell(`Order declined and refunded: ${o.title}`);
      return NextResponse.json({ ok: true });
    }
    case "cancel": {
      // Buyer cancels an on-site booking: refund follows the seller's cancellation policy.
      if (role !== "buyer" || o.kind !== "onsite") return bad("Only the buyer can cancel a booking. For other problems use Report a problem.", 403);
      if (!["booked", "awaiting_balance"].includes(o.status)) return bad("This booking can't be cancelled now.");
      const policy = isCancellation(o.cancellation) ? o.cancellation : "moderate";
      const fraction = CANCELLATION[policy].refundFraction(daysUntil(o.event_date));
      if (!(await set({ status: "cancelled" }, o.status))) return bad("Couldn't cancel.");
      const refunded = await refundOrder(o, Math.floor(o.paid_pence * fraction), "buyer cancelled");
      if (o.event_date) await admin.from("service_availability").delete().eq("seller_id", o.seller_id).eq("day", o.event_date).eq("order_id", id);
      const fresh = (await admin.from("service_orders").select("*").eq("id", id).maybeSingle<Order>()).data!;
      // Whatever the policy lets the seller keep is paid to them.
      if (fresh.paid_pence - fresh.refunded_pence > 0) await releaseOrder({ ...fresh, status: "cancelled" }, "cancelled", "resolved", null, `Cancelled by the buyer under the ${CANCELLATION[policy].label} policy. Refund £${(refunded / 100).toFixed(2)}; the rest goes to the seller.`, "cancelled");
      else await addEvent(id, user.id, "cancelled", `Cancelled by the buyer. Full refund of £${(refunded / 100).toFixed(2)}.`);
      await tell(`Booking cancelled: ${o.title}`);
      return NextResponse.json({ ok: true, refunded });
    }
    case "dispute": {
      const reason = clean(b.body, 2000);
      if (reason.length < 10) return bad("Tell us what went wrong (at least 10 characters).", 400);
      if (!["in_progress", "delivered", "revision", "booked", "awaiting_balance", "performed"].includes(o.status)) return bad("This order can't be reported now. Contact us instead.");
      if (!(await set({ status: "disputed", dispute_reason: reason, auto_release_at: null }, o.status))) return bad("Couldn't report the problem.");
      await addEvent(id, user.id, "dispute", reason);
      await tell(`Problem reported on ${o.title}`, "The payment is frozen while GRID reviews it.");
      return NextResponse.json({ ok: true });
    }
    default:
      return bad("Unknown action", 400);
  }
}
