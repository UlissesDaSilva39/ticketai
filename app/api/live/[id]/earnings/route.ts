import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID, currentUser } from "@/lib/live/server";
import { earningsSummary, type PurchaseKind } from "@/lib/live/session-money";

export const dynamic = "force-dynamic";

// GET /api/live/<id>/earnings: the host's money from this session (host only).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const admin = createAdminClient();
  const { data: s } = await admin.from("live_streams").select("host_id").eq("id", id).maybeSingle();
  if (!s || s.host_id !== user.id) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const [{ data: rows }, { data: gifts }, { count: tickets }] = await Promise.all([
    admin.from("session_purchases").select("kind, status, amount_pence, host_earn_pence").eq("stream_id", id).neq("status", "pending_payment").neq("status", "cancelled").limit(20000),
    admin.from("gift_sends").select("host_earn_pence").eq("stream_id", id).eq("status", "active").limit(20000),
    admin.from("session_purchases").select("id", { count: "exact", head: true }).eq("stream_id", id).eq("kind", "ticket").in("status", ["paid", "earned"]),
  ]);
  const tips = (gifts ?? []).reduce((a, g) => a + (g.host_earn_pence ?? 0), 0);
  return NextResponse.json({ ...earningsSummary((rows ?? []) as { kind: PurchaseKind; status: string; amount_pence: number; host_earn_pence: number }[], tips), ticketHolders: tickets ?? 0 }, { headers: { "cache-control": "no-store" } });
}
