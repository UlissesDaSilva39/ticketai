import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { canCheckIn, parseScan, refusal } from "@/lib/tickets/checkin";

export const dynamic = "force-dynamic";

// POST /api/tickets/check-in { qrCode } : let a ticket holder in at the door.
// Only the event's organiser (or a GRID admin) can do this, and each ticket only once.
export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

    const rl = await rateLimitShared(`checkin:${user.id}`, 120, 60_000);
    if (!rl.ok) return NextResponse.json({ error: "Too many scans. Wait a moment and try again." }, { status: 429 });

    const { qrCode } = await req.json().catch(() => ({}));
    const scan = parseScan(qrCode);
    if (!scan) return NextResponse.json({ error: "QR code required" }, { status: 400 });

    const admin = createAdminClient();
    let q = admin.from("tickets").select("id, event_id, status, checked_in_at, ticket_type, qr_code").eq("qr_code", scan.qrCode);
    if (scan.ticketId) q = q.eq("id", scan.ticketId);
    const { data: ticket } = await q.maybeSingle();
    if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

    const [{ data: event }, { data: me }] = await Promise.all([
      admin.from("events").select("title, organizer_id").eq("id", ticket.event_id).maybeSingle(),
      admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    ]);
    // Same answer as "not found", so codes for other people's events can't be probed.
    if (!canCheckIn(user.id, event?.organizer_id, me?.role === "admin")) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

    const no = refusal(ticket.status, ticket.checked_in_at);
    if (no) return NextResponse.json({ error: no, checked_in_at: ticket.checked_in_at, event_title: event?.title }, { status: 400 });

    // Only flips a ticket that is still unused, so two scanners can't both let it in.
    const now = new Date().toISOString();
    const { data: updated, error: updateError } = await admin.from("tickets")
      .update({ status: "used", checked_in_at: now })
      .eq("id", ticket.id).is("checked_in_at", null).neq("status", "used")
      .select("id");
    if (updateError) throw updateError;
    if (!updated || updated.length === 0) return NextResponse.json({ error: "Already checked in", event_title: event?.title }, { status: 400 });

    return NextResponse.json({ success: true, ticket_type: ticket.ticket_type, event_title: event?.title || "Event", checked_in_at: now });
  } catch (err) {
    console.error("[check-in]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Check-in failed. Please try again." }, { status: 500 });
  }
}
