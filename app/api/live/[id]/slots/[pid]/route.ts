import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID, currentUser } from "@/lib/live/server";
import { earnPurchase, refundPurchase } from "@/lib/live/session-pay";

export const dynamic = "force-dynamic";

// PATCH /api/live/<id>/slots/<purchaseId> { state: "playing" | "played" | "skipped" }: host only.
// Played -> the host earns it. Skipped -> the artist is refunded.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!UUID.test(id) || !UUID.test(pid)) return NextResponse.json({ error: "Slot not found." }, { status: 404 });
  const admin = createAdminClient();
  const { data: p } = await admin.from("session_purchases").select("id, host_id, kind, status, slot_state").eq("id", pid).eq("stream_id", id).maybeSingle();
  if (!p || p.kind !== "slot") return NextResponse.json({ error: "Slot not found." }, { status: 404 });
  if (p.host_id !== user.id) return NextResponse.json({ error: "Only the host can do that." }, { status: 403 });
  if (p.status !== "paid") return NextResponse.json({ error: "This slot is already done." }, { status: 409 });
  const { state } = await req.json().catch(() => ({}));

  if (state === "playing") {
    await admin.from("session_purchases").update({ slot_state: "queued" }).eq("stream_id", id).eq("kind", "slot").eq("slot_state", "playing");
    await admin.from("session_purchases").update({ slot_state: "playing" }).eq("id", pid);
    return NextResponse.json({ state: "playing" });
  }
  if (state === "played") {
    await admin.from("session_purchases").update({ slot_state: "played" }).eq("id", pid);
    await earnPurchase(pid);
    return NextResponse.json({ state: "played" });
  }
  if (state === "skipped") {
    await admin.from("session_purchases").update({ slot_state: "skipped" }).eq("id", pid);
    const refunded = await refundPurchase(pid, "The host skipped your track, so you've been refunded in full.");
    return NextResponse.json({ state: "skipped", refunded });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
