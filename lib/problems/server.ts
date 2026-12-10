import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyServer } from "@/lib/notify-server";
import {
  BUYER_REPLY_DAYS, MAX_PHOTOS, OPEN, REMIND_HOURS_LEFT, addWorkingDays, buyerDue, caseRef, checkPartial, checkReport, isOpen, outcomeText, ownPhoto, reasonLabel, sellerDue,
  GRID_DECIDE_WORKING_DAYS, type OrderKind, type Outcome,
} from "./core";
import { freeze, loadOrder, refund, release, type OrderRef } from "./orders";
import { wantsNotification } from "@/lib/trust/settings";

// GRID Problem centre (server). Cases live in problem_cases / problem_case_events (service role only).

export type CaseRow = {
  id: string; case_no: number; order_kind: OrderKind; order_id: string; title: string; amount_pence: number;
  buyer_id: string; seller_id: string; reason: string; details: string; status: string;
  seller_due_at: string; buyer_due_at: string | null; reminded_at: string | null; escalated_at: string | null;
  offer: { pence: number; note: string } | null; outcome: Outcome | null; outcome_pence: number | null; outcome_note: string | null;
  decided_by: string | null; resolved_at: string | null; created_at: string; updated_at: string;
};
export type EventRow = { id: string; case_id: string; actor_id: string | null; role: "buyer" | "seller" | "grid" | "system"; kind: string; body: string | null; photos: string[]; created_at: string };
type Role = "buyer" | "seller" | "grid";

const BUCKET = "problem-evidence";
const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://ticketai-grid-8779.vercel.app").replace(/\/$/, "");
const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;
const nowIso = () => new Date().toISOString();
export const caseHref = (no: number) => `/problems/${caseRef(no)}`;

// ---------- notifications (in-app + email) ----------
async function emailOf(userId: string) {
  try { return (await createAdminClient().auth.admin.getUserById(userId)).data.user?.email ?? null; } catch { return null; }
}
async function tell(userId: string, c: Pick<CaseRow, "case_no">, title: string, body: string) {
  const href = caseHref(c.case_no);
  await notifyServer({ userId, type: "marketplace_sale", title, body, href }).catch(() => undefined);
  // Case emails follow the "Problems & disputes" email switch (the in-app notice always shows).
  if (!process.env.RESEND_API_KEY || !(await wantsNotification(userId, "problem", "email"))) return;
  const to = await emailOf(userId);
  if (!to) return;
  await new Resend(process.env.RESEND_API_KEY).emails
    .send({ from: process.env.RESEND_FROM || "GRID Support <onboarding@resend.dev>", to, subject: `${title} (${caseRef(c.case_no)})`.slice(0, 150), text: `${body}\n\nOpen the case: ${siteUrl()}${href}` })
    .catch((e: unknown) => console.error("[problem email]", e instanceof Error ? e.message : e));
}
async function tellTeam(c: CaseRow, title: string) {
  const inbox = process.env.SUPPORT_INBOX || process.env.CONTACT_INBOX;
  if (!inbox || !process.env.RESEND_API_KEY) return;
  await new Resend(process.env.RESEND_API_KEY).emails
    .send({ from: process.env.RESEND_FROM || "GRID Support <onboarding@resend.dev>", to: inbox, subject: `${title}: ${caseRef(c.case_no)} · ${c.title}`.slice(0, 150), text: `${reasonLabel(c.reason)} · ${gbp(c.amount_pence)}\n\n${siteUrl()}/admin/problems/${caseRef(c.case_no)}` })
    .catch(() => undefined);
}

async function addEv(caseId: string, actorId: string | null, role: EventRow["role"], kind: string, body: string | null, photos: string[] = []) {
  await createAdminClient().from("problem_case_events").insert({ case_id: caseId, actor_id: actorId, role, kind, body, photos });
}

/** Moves a case from one status to another only if it is still in that status (safe against double clicks). */
async function move(c: CaseRow, from: string[], patch: Partial<CaseRow>) {
  const { data } = await createAdminClient().from("problem_cases").update({ ...patch, updated_at: nowIso() }).eq("id", c.id).in("status", from).select("*");
  return (data?.[0] as CaseRow | undefined) ?? null;
}

const cleanPhotos = (v: unknown, userId: string) => (Array.isArray(v) ? v.filter((p) => ownPhoto(p, userId)).slice(0, MAX_PHOTOS) as string[] : []);
const clean = (v: unknown, max = 3000) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// ---------- opening a case ----------
export async function openCase(userId: string, b: { kind: OrderKind; orderId: string; reason: unknown; details: unknown; photos?: unknown }): Promise<{ ok: true; caseNo: number } | { ok: false; error: string; status: number; caseNo?: number }> {
  const o = await loadOrder(b.kind, b.orderId);
  if (!o || o.buyerId !== userId) return { ok: false, error: "Order not found.", status: 404 };
  const bad = checkReport(b, b.kind);
  if (bad) return { ok: false, error: bad, status: 400 };
  const admin = createAdminClient();
  const { data: existing } = await admin.from("problem_cases").select("case_no").eq("order_kind", b.kind).eq("order_id", b.orderId).in("status", OPEN).maybeSingle();
  if (existing) return { ok: false, error: "There's already an open case for this order.", status: 409, caseNo: existing.case_no as number };
  if (o.blocked) return { ok: false, error: o.blocked, status: 409 };
  const details = clean(b.details);
  const photos = cleanPhotos(b.photos, userId);
  const { data: c, error } = await admin.from("problem_cases").insert({
    order_kind: o.kind, order_id: o.id, title: o.title.slice(0, 200), amount_pence: o.refundablePence, buyer_id: o.buyerId, seller_id: o.sellerId,
    reason: b.reason, details, seller_due_at: sellerDue(Date.now()),
  }).select("*").single<CaseRow>();
  if (error || !c) return { ok: false, error: error?.code === "23505" ? "There's already an open case for this order." : "Couldn't open the case. Please try again.", status: error?.code === "23505" ? 409 : 500 };
  await addEv(c.id, userId, "buyer", "opened", `${reasonLabel(c.reason)}: ${details}`, photos);
  await addEv(c.id, null, "system", "message", `Case opened. The payment is frozen. The seller has until ${new Date(c.seller_due_at).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "2-digit", minute: "2-digit" })} to reply.`);
  await freeze(o, details, userId).catch((e) => console.error("[problem freeze]", e));
  await tell(o.sellerId, c, `A buyer reported a problem: ${o.title}`, `${reasonLabel(c.reason)}: "${details.slice(0, 300)}"\n\nThe payment is frozen. Please reply within 24 hours: refund, offer a fix, or share your side. If you don't, the GRID team will decide.`);
  await tell(o.buyerId, c, `Case opened: ${o.title}`, "We've frozen the payment. The seller has 24 hours to reply. We'll tell you as soon as they do.");
  return { ok: true, caseNo: c.case_no };
}

// ---------- reading ----------
export async function caseByNo(no: number) {
  const { data } = await createAdminClient().from("problem_cases").select("*").eq("case_no", no).maybeSingle<CaseRow>();
  return data ?? null;
}

async function names(ids: string[]) {
  const { data } = await createAdminClient().from("profiles").select("id, full_name, username").in("id", [...new Set(ids)]);
  return new Map((data ?? []).map((p) => [p.id as string, (p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) || "GRID member"]));
}

/** Everything a page needs to show one case to the buyer, the seller or the GRID team. */
export async function caseView(no: number, viewerId: string, asGrid = false) {
  await runDueJobs().catch(() => undefined); // deadlines are checked whenever a case is opened, as well as by the daily job
  const c = await caseByNo(no);
  if (!c) return null;
  const role: Role | null = c.buyer_id === viewerId ? "buyer" : c.seller_id === viewerId ? "seller" : asGrid ? "grid" : null;
  if (!role) return null;
  const admin = createAdminClient();
  const [{ data: evs }, who, order] = await Promise.all([
    admin.from("problem_case_events").select("*").eq("case_id", c.id).order("created_at"),
    names([c.buyer_id, c.seller_id]),
    loadOrder(c.order_kind, c.order_id),
  ]);
  const events = (evs ?? []) as EventRow[];
  const paths = [...new Set(events.flatMap((e) => e.photos ?? []))];
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }
  return {
    c, role,
    buyerName: who.get(c.buyer_id) ?? "Buyer", sellerName: who.get(c.seller_id) ?? "Seller",
    orderHref: role === "seller" ? order?.sellerHref ?? "/orders" : order?.buyerHref ?? "/orders",
    events: events.map((e) => ({ ...e, photoUrls: (e.photos ?? []).map((p) => signed.get(p)).filter(Boolean) as string[] })),
    outcome: outcomeText(c),
    reviewBy: c.escalated_at ? new Date(addWorkingDays(Date.parse(c.escalated_at), GRID_DECIDE_WORKING_DAYS)).toISOString() : null,
  };
}

/** Cases where this member is the buyer or the seller, newest first. */
export async function myCases(userId: string) {
  await runDueJobs().catch(() => undefined);
  const { data, error } = await createAdminClient().from("problem_cases").select("*").or(`buyer_id.eq.${userId},seller_id.eq.${userId}`).order("created_at", { ascending: false }).limit(200);
  if (error) return { ready: false, cases: [] as CaseRow[], names: new Map<string, string>() };
  const cases = (data ?? []) as CaseRow[];
  return { ready: true, cases, names: await names(cases.flatMap((c) => [c.buyer_id, c.seller_id])) };
}

/** Open case on an order, if any (for "View case" on order pages). */
export async function openCaseFor(kind: OrderKind, orderId: string) {
  const { data } = await createAdminClient().from("problem_cases").select("case_no, status").eq("order_kind", kind).eq("order_id", orderId).order("created_at", { ascending: false }).limit(1);
  return (data?.[0] as { case_no: number; status: string } | undefined) ?? null;
}

// ---------- buyer and seller actions ----------
export type Action = "message" | "refund_full" | "offer" | "share_side" | "accept_offer" | "ask_grid" | "close";

export async function act(no: number, userId: string, action: Action, b: Record<string, unknown>): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const c = await caseByNo(no);
  if (!c) return { ok: false, error: "Case not found.", status: 404 };
  const role: Role | null = c.buyer_id === userId ? "buyer" : c.seller_id === userId ? "seller" : null;
  if (!role) return { ok: false, error: "Case not found.", status: 404 };
  if (!isOpen(c.status)) return { ok: false, error: "This case is closed.", status: 409 };
  const text = clean(b.body);
  const photos = cleanPhotos(b.photos, userId);
  const other = role === "buyer" ? c.seller_id : c.buyer_id;
  const order = await loadOrder(c.order_kind, c.order_id);
  if (!order) return { ok: false, error: "Order not found.", status: 404 };

  if (action === "message") {
    if (!text && !photos.length) return { ok: false, error: "Write a message or add a photo.", status: 400 };
    await addEv(c.id, userId, role, "message", text || null, photos);
    await createAdminClient().from("problem_cases").update({ updated_at: nowIso() }).eq("id", c.id);
    await tell(other, c, `New message on your case: ${c.title}`, text.slice(0, 400) || "New photos were added.");
    return { ok: true };
  }
  if (role === "seller" && action === "refund_full") {
    const moved = await move(c, ["awaiting_seller", "awaiting_buyer", "under_review"], { status: "resolved", outcome: "refund_full", outcome_pence: order.refundablePence, resolved_at: nowIso(), outcome_note: "The seller refunded in full." });
    if (!moved) return { ok: false, error: "This case just changed. Refresh and try again.", status: 409 };
    try { await refund(order, null, c.case_no, userId, "Refunded in full by the seller."); } catch (e) {
      await createAdminClient().from("problem_cases").update({ status: c.status, outcome: null, outcome_pence: null, resolved_at: null, outcome_note: null }).eq("id", c.id);
      console.error("[problem refund]", e);
      return { ok: false, error: "The refund didn't go through. Please try again, or contact us.", status: 502 };
    }
    await addEv(c.id, userId, "seller", "refund", text || `Refunded in full (${gbp(order.refundablePence)}).`);
    await tell(c.buyer_id, c, `You've been refunded: ${c.title}`, `The seller refunded you ${gbp(order.refundablePence)}. It can take 5–10 days to reach your card.`);
    return { ok: true };
  }
  if (role === "seller" && action === "offer") {
    const pence = Math.round(Number(b.pence));
    const bad = checkPartial(pence, order.refundablePence);
    if (bad) return { ok: false, error: bad, status: 400 };
    if (text.length < 5) return { ok: false, error: "Add a short note for the buyer.", status: 400 };
    const moved = await move(c, ["awaiting_seller", "awaiting_buyer"], { status: "awaiting_buyer", offer: { pence, note: text }, buyer_due_at: buyerDue(Date.now()) });
    if (!moved) return { ok: false, error: "This case is with the GRID team now. Send a message instead.", status: 409 };
    await addEv(c.id, userId, "seller", "offer", `Offer: refund ${gbp(pence)}. "${text}"`, photos);
    await tell(c.buyer_id, c, `The seller offered a fix: ${c.title}`, `Refund of ${gbp(pence)}. "${text.slice(0, 300)}"\n\nAccept it, or ask GRID to decide, within ${BUYER_REPLY_DAYS} days.`);
    return { ok: true };
  }
  if (role === "seller" && action === "share_side") {
    if (text.length < 10) return { ok: false, error: "Explain what happened (at least 10 characters).", status: 400 };
    const moved = await move(c, ["awaiting_seller", "awaiting_buyer"], { status: "under_review", escalated_at: nowIso() });
    if (!moved) return { ok: false, error: "This case is already with the GRID team. Send a message instead.", status: 409 };
    await addEv(c.id, userId, "seller", "side", text, photos);
    await addEv(c.id, null, "system", "escalated", "The seller shared their side. The GRID team will review the case and decide.");
    await tell(c.buyer_id, c, `The seller replied: ${c.title}`, `"${text.slice(0, 300)}"\n\nThe GRID team will review the case, usually within 2 working days.`);
    await tellTeam(moved, "Case to review");
    return { ok: true };
  }
  if (role === "buyer" && action === "accept_offer") {
    if (c.status !== "awaiting_buyer" || !c.offer) return { ok: false, error: "There's no offer to accept.", status: 409 };
    const moved = await move(c, ["awaiting_buyer"], { status: "resolved", outcome: "refund_partial", outcome_pence: c.offer.pence, resolved_at: nowIso(), outcome_note: "The buyer accepted the seller's offer." });
    if (!moved) return { ok: false, error: "This case just changed. Refresh and try again.", status: 409 };
    try { await refund(order, c.offer.pence, c.case_no, userId, `Buyer accepted a refund of ${gbp(c.offer.pence)}.`); } catch (e) {
      await createAdminClient().from("problem_cases").update({ status: "awaiting_buyer", outcome: null, outcome_pence: null, resolved_at: null, outcome_note: null }).eq("id", c.id);
      console.error("[problem refund]", e);
      return { ok: false, error: "The refund didn't go through. Please try again, or contact us.", status: 502 };
    }
    await addEv(c.id, userId, "buyer", "offer_accepted", `Accepted the refund of ${gbp(c.offer.pence)}.`);
    await tell(c.seller_id, c, `Your offer was accepted: ${c.title}`, `The buyer accepted a refund of ${gbp(c.offer.pence)}. The rest of the payment is yours.`);
    return { ok: true };
  }
  if (role === "buyer" && action === "ask_grid") {
    // The seller gets their 24 hours first; after an offer the buyer can ask GRID straight away.
    const moved = await move(c, ["awaiting_buyer"], { status: "under_review", escalated_at: nowIso() });
    if (!moved) return { ok: false, error: c.status === "awaiting_seller" ? "The seller has 24 hours to reply first. If they don't, GRID will decide." : "This case is already with the GRID team.", status: 409 };
    await addEv(c.id, userId, "buyer", "offer_declined", text || "Declined the offer and asked GRID to decide.");
    await addEv(c.id, null, "system", "escalated", "Sent to the GRID team, who will decide, usually within 2 working days.");
    await tell(c.seller_id, c, `The buyer asked GRID to decide: ${c.title}`, "The GRID team will review the case. You can still add messages and photos.");
    await tellTeam(moved, "Case to review");
    return { ok: true };
  }
  if (role === "buyer" && action === "close") {
    const moved = await move(c, ["awaiting_seller", "awaiting_buyer", "under_review"], { status: "closed", outcome: "closed_by_buyer", resolved_at: nowIso(), outcome_note: "The buyer said the problem is solved." });
    if (!moved) return { ok: false, error: "This case just changed. Refresh and try again.", status: 409 };
    await release(order, userId, "The buyer closed the case: problem solved.").catch((e) => console.error("[problem release]", e));
    await addEv(c.id, userId, "buyer", "closed", text || "Problem solved. Case closed.");
    await tell(c.seller_id, c, `Case closed: ${c.title}`, "The buyer says the problem is solved. The payment is no longer frozen.");
    return { ok: true };
  }
  return { ok: false, error: "You can't do that on this case.", status: 403 };
}

// ---------- GRID team ----------
export async function queue(filter: "open" | "review" | "all" = "open") {
  await runDueJobs().catch(() => undefined);
  let q = createAdminClient().from("problem_cases").select("*").order("seller_due_at", { ascending: true }).limit(300);
  if (filter === "open") q = q.in("status", OPEN);
  if (filter === "review") q = q.eq("status", "under_review");
  const { data, error } = await q;
  if (error) return { ready: false, cases: [] as CaseRow[], names: new Map<string, string>() };
  const cases = (data ?? []) as CaseRow[];
  // Under review first (oldest escalation first), then by the seller's deadline.
  cases.sort((a, b) => Number(b.status === "under_review") - Number(a.status === "under_review") || Date.parse(a.escalated_at ?? a.seller_due_at) - Date.parse(b.escalated_at ?? b.seller_due_at));
  return { ready: true, cases, names: await names(cases.flatMap((c) => [c.buyer_id, c.seller_id])) };
}

export async function teamMessage(no: number, adminId: string, text: string) {
  const c = await caseByNo(no);
  if (!c) return { ok: false as const, error: "Case not found.", status: 404 };
  const body = clean(text);
  if (body.length < 2) return { ok: false as const, error: "Write a message.", status: 400 };
  await addEv(c.id, adminId, "grid", "message", body);
  await Promise.all([tell(c.buyer_id, c, `GRID replied on your case: ${c.title}`, body.slice(0, 500)), tell(c.seller_id, c, `GRID replied on your case: ${c.title}`, body.slice(0, 500))]);
  return { ok: true as const };
}

/** A person at GRID decides. The reason is shown to both sides. */
export async function decide(no: number, adminId: string, b: { outcome: unknown; pence?: unknown; reason: unknown }) {
  const c = await caseByNo(no);
  if (!c) return { ok: false as const, error: "Case not found.", status: 404 };
  if (!isOpen(c.status)) return { ok: false as const, error: "This case is already decided.", status: 409 };
  const reason = clean(b.reason);
  if (reason.length < 20) return { ok: false as const, error: "Write the reason both sides will see (at least 20 characters).", status: 400 };
  const outcome = b.outcome;
  if (outcome !== "refund_full" && outcome !== "refund_partial" && outcome !== "release") return { ok: false as const, error: "Choose a decision.", status: 400 };
  const order = await loadOrder(c.order_kind, c.order_id);
  if (!order) return { ok: false as const, error: "Order not found.", status: 404 };
  let pence: number | null = null;
  if (outcome === "refund_partial") {
    pence = Math.round(Number(b.pence));
    const bad = checkPartial(pence, order.refundablePence);
    if (bad) return { ok: false as const, error: bad, status: 400 };
  }
  const moved = await move(c, OPEN, { status: "resolved", outcome, outcome_pence: outcome === "refund_full" ? order.refundablePence : pence, outcome_note: reason, decided_by: adminId, resolved_at: nowIso() });
  if (!moved) return { ok: false as const, error: "This case just changed. Refresh and try again.", status: 409 };
  try {
    if (outcome === "release") await release(order, adminId, `GRID decision: ${reason}`);
    else await refund(order, outcome === "refund_full" ? null : pence, c.case_no, adminId, `GRID decision: ${reason}`);
  } catch (e) {
    await createAdminClient().from("problem_cases").update({ status: c.status, outcome: null, outcome_pence: null, outcome_note: null, decided_by: null, resolved_at: null }).eq("id", c.id);
    console.error("[problem decide]", e);
    return { ok: false as const, error: "The payment step failed (Stripe). Nothing was changed. Try again.", status: 502 };
  }
  const summary = outcomeText(moved);
  await addEv(c.id, adminId, "grid", "decision", `${summary}. ${reason}`);
  await Promise.all([tell(c.buyer_id, moved, `GRID decided your case: ${c.title}`, `${summary}.\n\n${reason}`), tell(c.seller_id, moved, `GRID decided your case: ${c.title}`, `${summary}.\n\n${reason}`)]);
  return { ok: true as const, case: moved };
}

// ---------- deadlines (daily job + whenever cases are read) ----------
let lastRun = 0;
export async function runDueJobs(force = false) {
  if (!force && Date.now() - lastRun < 60_000) return { escalated: 0, reminded: 0 };
  lastRun = Date.now();
  const admin = createAdminClient();
  const now = Date.now();
  const iso = new Date(now).toISOString();
  let escalated = 0, reminded = 0;
  // Seller missed the 24 hours, or the buyer didn't answer an offer in 3 days: the GRID team decides.
  const [{ data: late }, { data: lateBuyer }, { data: soon }] = await Promise.all([
    admin.from("problem_cases").select("*").eq("status", "awaiting_seller").lte("seller_due_at", iso).limit(100),
    admin.from("problem_cases").select("*").eq("status", "awaiting_buyer").lte("buyer_due_at", iso).limit(100),
    admin.from("problem_cases").select("*").eq("status", "awaiting_seller").is("reminded_at", null).lte("seller_due_at", new Date(now + REMIND_HOURS_LEFT * 3600_000).toISOString()).gt("seller_due_at", iso).limit(100),
  ]);
  for (const c of [...(late ?? []), ...(lateBuyer ?? [])] as CaseRow[]) {
    const moved = await move(c, [c.status], { status: "under_review", escalated_at: iso });
    if (!moved) continue;
    escalated++;
    const why = c.status === "awaiting_seller" ? "No reply from the seller in 24 hours." : "The buyer didn't answer the offer in 3 days.";
    await addEv(c.id, null, "system", "escalated", `${why} Sent to the GRID team, who will decide, usually within 2 working days.`);
    await Promise.all([tell(c.buyer_id, c, `Your case is with the GRID team: ${c.title}`, `${why} A person at GRID will decide, usually within 2 working days.`), tell(c.seller_id, c, `Your case is with the GRID team: ${c.title}`, `${why} You can still add messages and photos for the team.`)]);
    await tellTeam(moved, "Escalated case");
  }
  for (const c of (soon ?? []) as CaseRow[]) {
    const { data } = await admin.from("problem_cases").update({ reminded_at: iso }).eq("id", c.id).is("reminded_at", null).select("id");
    if (!data?.length) continue;
    reminded++;
    await addEv(c.id, null, "system", "reminder", `Reminder sent to the seller: ${REMIND_HOURS_LEFT} hours left to reply.`);
    await tell(c.seller_id, c, `${REMIND_HOURS_LEFT} hours left to reply: ${c.title}`, "Refund, offer a fix or share your side. If you don't reply, the GRID team will decide.");
  }
  return { escalated, reminded };
}

export type { OrderRef };
