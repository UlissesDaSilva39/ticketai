import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { cleanHttpsUrl } from "@/lib/ads/server";
import { UUID, currentUser } from "@/lib/live/server";
import { cleanQuestion } from "@/lib/live/sessions";
import { ticketOnSale } from "@/lib/live/session-money";
import { accessFor, loadPaidSession, privateSource, startCheckout, stateOf } from "@/lib/live/session-pay";

export const dynamic = "force-dynamic";

// POST /api/live/<id>/buy { kind: "ticket" | "priority" | "slot", question?, trackTitle?, trackUrl? } -> { url } (Stripe Checkout).
// Prices always come from the session, never from the browser.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  if (!rateLimit(`session-buy:${user.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });

  const s = await loadPaidSession(id);
  if (!s || !s.format) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  if (s.host_id === user.id) return NextResponse.json({ error: "It's your session 🙂" }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const access = await accessFor(s, user.id);
  let pence: number;
  let extra: { question_body?: string; track_title?: string; track_url?: string } | undefined;

  if (b.kind === "ticket") {
    if (!s.ticket_pence) return NextResponse.json({ error: "This session is free." }, { status: 400 });
    if (access.allowed) return NextResponse.json({ error: "You already have access." }, { status: 409 });
    const hasReplay = !!(await privateSource(s.id))?.replay_url;
    if (!ticketOnSale(stateOf(s), hasReplay)) return NextResponse.json({ error: "Tickets for this session are closed." }, { status: 409 });
    pence = s.ticket_pence;
  } else if (b.kind === "priority") {
    if (!s.priority_pence) return NextResponse.json({ error: "Priority questions are off for this session." }, { status: 400 });
    if (s.status === "ended") return NextResponse.json({ error: "This session has ended." }, { status: 409 });
    if (!access.allowed) return NextResponse.json({ error: "Get a ticket first." }, { status: 403 });
    const q = cleanQuestion(b.question);
    if (!q) return NextResponse.json({ error: "Write your question (at least 3 characters)." }, { status: 400 });
    pence = s.priority_pence;
    extra = { question_body: q };
  } else if (b.kind === "slot") {
    if (!s.slot_pence || !s.slot_count) return NextResponse.json({ error: "Feedback slots are off for this session." }, { status: 400 });
    if (s.status === "ended") return NextResponse.json({ error: "This session has ended." }, { status: 409 });
    if (!access.allowed) return NextResponse.json({ error: "Get a ticket first." }, { status: 403 });
    const title = String(b.trackTitle ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    const url = cleanHttpsUrl(b.trackUrl);
    if (!title || !url) return NextResponse.json({ error: "Add your track's name and an https:// link (SoundCloud, Spotify, YouTube, Dropbox…)." }, { status: 400 });
    const recent = new Date(Date.now() - 30 * 60000).toISOString();
    const [{ count: taken }, { count: holding }, { count: mine }] = await Promise.all([
      admin.from("session_purchases").select("id", { count: "exact", head: true }).eq("stream_id", s.id).eq("kind", "slot").in("status", ["paid", "earned"]),
      admin.from("session_purchases").select("id", { count: "exact", head: true }).eq("stream_id", s.id).eq("kind", "slot").eq("status", "pending_payment").gt("created_at", recent),
      admin.from("session_purchases").select("id", { count: "exact", head: true }).eq("stream_id", s.id).eq("kind", "slot").eq("buyer_id", user.id).in("status", ["paid", "earned"]),
    ]);
    if ((mine ?? 0) > 0) return NextResponse.json({ error: "You already have a slot in this session." }, { status: 409 });
    if ((taken ?? 0) + (holding ?? 0) >= s.slot_count) return NextResponse.json({ error: "All the feedback slots are taken." }, { status: 409 });
    pence = s.slot_pence;
    extra = { track_title: title, track_url: url };
  } else {
    return NextResponse.json({ error: "Choose what to buy." }, { status: 400 });
  }

  try {
    const origin = req.headers.get("origin") ?? new URL(req.url).origin;
    const url = await startCheckout({ s, buyer: { id: user.id, email: user.email }, kind: b.kind, pence, origin, extra });
    return NextResponse.json({ url });
  } catch (e) {
    console.error("[sessions buy]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Payments aren't available right now. You haven't been charged." }, { status: 503 });
  }
}
