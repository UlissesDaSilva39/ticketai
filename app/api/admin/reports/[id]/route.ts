import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/admin/audit";
import { setReviewStatus } from "@/lib/reviews/server";

export const dynamic = "force-dynamic";

// POST /api/admin/reports/<id> { action: "actioned" | "dismissed" | "reopen", note }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { action, note } = await req.json().catch(() => ({}));
  if (!["actioned", "dismissed", "reopen"].includes(action)) return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const resolution = typeof note === "string" ? note.trim().slice(0, 1000) || null : null;
  const patch = action === "reopen"
    ? { status: "open", resolution: null, handled_by: null, handled_at: null }
    : { status: action, resolution, handled_by: gate.user.id, handled_at: new Date().toISOString() };
  const { data, error } = await createAdminClient().from("content_reports").update(patch).eq("id", id).select("id, target_type, target_id").maybeSingle();
  if (error) {
    // Another open report for the same thing by the same person blocks a reopen.
    if (/duplicate|unique/i.test(error.message)) return NextResponse.json({ error: "That person already has an open report for this item." }, { status: 409 });
    return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  // A reported review that's actioned is taken down (GRID only removes abuse); reopening puts it back.
  if (data.target_type === "review") await setReviewStatus(data.target_id as string, action === "actioned" ? "removed" : "visible");
  // A reported wall post that's actioned stays down; dismissing or reopening puts it back
  // (only if GRID hid it: removed_by is empty. Posts the owner or writer removed stay removed).
  if (data.target_type === "wall") {
    const walls = createAdminClient().from("profile_wall");
    if (action === "actioned") await walls.update({ removed_at: new Date().toISOString(), removed_by: null }).eq("id", data.target_id as string);
    else await walls.update({ removed_at: null }).eq("id", data.target_id as string).is("removed_by", null);
  }
  await audit(gate.user.id, `report.${action}`, { type: "report", id }, { target: `${data.target_type}:${data.target_id}`, note: resolution });
  return NextResponse.json({ ok: true });
}
