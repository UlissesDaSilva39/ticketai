import { NextRequest, NextResponse } from "next/server";
import { audit } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { addEvent, refundOrder, releaseOrder, type Order } from "@/lib/services/orders";
import { notifyServer } from "@/lib/notify-server";

export const dynamic = "force-dynamic";

// POST /api/admin/service-orders/<id> { action: "refund" | "release" | "split", percent, note }
// Admins settle a reported problem. Every decision is written to the order's timeline.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const { action, percent, note } = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const { data: o } = await admin.from("service_orders").select("*").eq("id", id).maybeSingle<Order>();
  if (!o) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (o.status !== "disputed") return NextResponse.json({ error: "Only reported orders can be settled here." }, { status: 409 });
  const why = typeof note === "string" ? note.trim().slice(0, 1000) : "";
  const pct = action === "refund" ? 100 : action === "release" ? 0 : Math.round(Number(percent));
  if (!(pct >= 0 && pct <= 100)) return NextResponse.json({ error: "Refund percent must be 0 to 100." }, { status: 400 });
  try {
    const refunded = pct ? await refundOrder(o, Math.floor(((o.paid_pence - o.refunded_pence) * pct) / 100), `admin ${action}`) : 0;
    const summary = `GRID decision: ${pct === 100 ? "full refund to the buyer" : pct === 0 ? "payment released to the seller" : `${pct}% refunded to the buyer, the rest to the seller`}. Refunded £${(refunded / 100).toFixed(2)}.${why ? ` ${why}` : ""}`;
    await admin.from("service_orders").update({ resolution: summary.slice(0, 1000) }).eq("id", id);
    await releaseOrder(o, "disputed", "resolved", gate.user.id, summary, pct === 100 ? "refunded" : undefined);
    for (const u of [o.buyer_id, o.seller_id]) await notifyServer({ userId: u, type: "messages", title: `Decision on ${o.title}`, body: summary.slice(0, 120), href: `/services/orders/${id}` }).catch(() => undefined);
    await audit(gate.user.id, `service_order.${action}`, { type: "service_order", id }, { refund_percent: pct, refunded_pence: refunded, note: why });
    return NextResponse.json({ ok: true, refunded });
  } catch (e) {
    await addEvent(id, gate.user.id, "resolved", `Admin action failed: ${e instanceof Error ? e.message : e}`).catch(() => undefined);
    console.error("[admin/service-orders] refund", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "The Stripe refund failed. Check the order in the Stripe dashboard and try again." }, { status: 502 });
  }
}
