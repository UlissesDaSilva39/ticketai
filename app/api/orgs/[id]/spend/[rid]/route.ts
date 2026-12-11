import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { orgGate } from "@/lib/orgs/gate";
import { UUID, logOrg } from "@/lib/orgs/server";
import { canDecide, gbp, nextStatus } from "@/lib/orgs/spend";
import { notifyServer } from "@/lib/notify-server";
import { onSpendDecision } from "@/lib/bookings/server";

export const dynamic = "force-dynamic";

// PATCH /api/orgs/<id>/spend/<rid> { action: "approve" | "decline" | "cancel", note? }
// Admins and owners approve or decline (never their own); the person who asked can withdraw it.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; rid: string }> }) {
  const { id, rid } = await params;
  if (!UUID.test(rid)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const g = await orgGate(id, "view");
  if ("res" in g) return g.res;
  const b = await req.json().catch(() => ({}));
  const action = b.action;
  if (action !== "approve" && action !== "decline" && action !== "cancel") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const admin = createAdminClient();
  const { data: r } = await admin.from("org_spend_requests").select("id, org_id, requester_id, title, amount_pence, status").eq("id", rid).eq("org_id", g.m.org.id).maybeSingle();
  if (!r) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (action === "cancel" ? r.requester_id !== g.user.id : !canDecide(g.m.role, g.user.id, r.requester_id as string | null))
    return NextResponse.json({ error: action === "cancel" ? "Only the person who asked can withdraw it." : r.requester_id === g.user.id ? "Someone else on the team has to approve your own request." : "Only admins and owners can decide." }, { status: 403 });
  const to = nextStatus(r.status as string, action);
  if (!to) return NextResponse.json({ error: "This request has already been decided." }, { status: 409 });
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 500) || null : null;
  const { data: done, error } = await admin.from("org_spend_requests")
    .update({ status: to, decided_by: g.user.id, decided_at: new Date().toISOString(), decision_note: note })
    .eq("id", rid).eq("status", "waiting").select("id");
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  if (!done?.length) return NextResponse.json({ error: "This request has already been decided." }, { status: 409 });
  await logOrg(g.m.org.id, g.user.id, `spend.${action}`, action === "cancel" ? null : (r.requester_id as string | null), { title: r.title, amount_pence: r.amount_pence, request_id: rid });
  // A booking offer waiting on this decision goes out (or stops) now.
  await onSpendDecision(rid, action === "approve", req.headers.get("origin") ?? new URL(req.url).origin, action === "cancel").catch((e) => console.error("[offer decision]", e));
  if (action !== "cancel" && r.requester_id) {
    await notifyServer({ userId: r.requester_id as string, type: "messages", title: `${action === "approve" ? "Approved" : "Declined"}: ${r.title}`, body: `${gbp(r.amount_pence as number)} in ${g.m.org.name}${note ? ` · “${note}”` : ""}`, href: `/business/admin?org=${g.m.org.slug}&tab=approvals` });
  }
  return NextResponse.json({ ok: true, status: to });
}
