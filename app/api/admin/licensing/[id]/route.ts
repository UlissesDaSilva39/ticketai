import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/admin/audit";
import { removeAndRefund, setTrackStatus } from "@/lib/licensing/rights";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

// POST /api/admin/licensing/<listingId> { action: "pause" | "restore" | "remove_refund", reportId?, note? }
// GRID team actions on a licensed track with a rights report (agreement clause 7.4).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 1000) || null : null;
  const reportId = typeof b.reportId === "string" && UUID.test(b.reportId) ? b.reportId : null;

  let result: Record<string, unknown>;
  if (b.action === "pause" || b.action === "restore") {
    const r = await setTrackStatus(id, b.action === "pause" ? "paused" : "active");
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 404 });
    result = { status: r.summary.status };
  } else if (b.action === "remove_refund") {
    const r = await removeAndRefund(id);
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 404 });
    result = { status: "deleted", refunded: r.refunded, refundedPence: r.refundedPence, failed: r.failed.length };
    // Removing the track settles every open rights report on it.
    await createAdminClient().from("content_reports").update({ status: "actioned", resolution: note ?? `Track removed; ${r.refunded} buyer(s) refunded.`, handled_by: gate.user.id, handled_at: new Date().toISOString() })
      .eq("target_type", "licence").eq("target_id", id).eq("status", "open");
  } else return NextResponse.json({ error: "Unknown action." }, { status: 400 });

  await audit(gate.user.id, `licence.${b.action}`, { type: "licence", id }, { report: reportId, note, ...result });
  return NextResponse.json({ ok: true, ...result });
}
