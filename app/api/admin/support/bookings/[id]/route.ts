import { NextRequest, NextResponse } from "next/server";
import { audit } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { buildIcs, slotLabel } from "@/lib/support/schedule";
import { organiserEmail, sendSupportMail, supportInbox } from "@/lib/support/mail";

export const dynamic = "force-dynamic";

// PATCH /api/admin/support/bookings/<id> { status: "cancelled" | "done" | "booked" }  (admins only)
// Cancelling emails the customer a calendar cancellation.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const b = await req.json().catch(() => ({}));
  if (!["cancelled", "done", "booked"].includes(b.status)) return NextResponse.json({ error: "Unknown status." }, { status: 400 });
  const admin = createAdminClient();
  const { data: bk } = await admin.from("support_bookings").select("id, name, email, starts_at, ends_at, status").eq("id", id).maybeSingle();
  if (!bk) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  const { error } = await admin.from("support_bookings").update({ status: b.status }).eq("id", id);
  if (error) return NextResponse.json({ error: error.code === "23505" ? "That time has been booked by someone else." : "Couldn't save." }, { status: error.code === "23505" ? 409 : 500 });

  if (b.status === "cancelled" && bk.status === "booked") {
    const start = new Date(bk.starts_at);
    const minutes = Math.round((new Date(bk.ends_at).getTime() - start.getTime()) / 60000);
    await sendSupportMail({
      to: bk.email,
      replyTo: supportInbox() || undefined,
      subject: `Cancelled: your call with GRID on ${slotLabel(bk.starts_at)}`,
      text: `Hi ${bk.name},\n\nSorry, we've had to cancel your call on ${slotLabel(bk.starts_at)} (UK time). Please book another time from Remi, the help button on GRID, or reply to this email.\n\nGRID Support`,
      ics: buildIcs({ uid: `${bk.id}@grid-support`, start, minutes, summary: "Call with GRID Support", description: "This call was cancelled.", organizerEmail: organiserEmail(), attendeeEmail: bk.email, attendeeName: bk.name, method: "CANCEL" }),
    });
  }
  await audit(gate.user.id, "support_booking.update", { type: "support_booking", id }, { status: b.status ?? null });
  return NextResponse.json({ ok: true });
}
