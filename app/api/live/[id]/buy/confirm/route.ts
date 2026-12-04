import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { currentUser } from "@/lib/live/server";
import { markPurchasePaid } from "@/lib/live/session-pay";

export const dynamic = "force-dynamic";

// POST /api/live/<id>/buy/confirm { sessionId }: the return page from Stripe (the webhook does the same).
export async function POST(req: NextRequest) {
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { sessionId } = await req.json().catch(() => ({}));
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) return NextResponse.json({ error: "Bad session" }, { status: 400 });
  try {
    const cs = await stripe.checkout.sessions.retrieve(sessionId);
    if (cs.client_reference_id !== user.id || cs.metadata?.type !== "session_purchase") return NextResponse.json({ error: "Not your payment" }, { status: 403 });
    const row = await markPurchasePaid(cs);
    return NextResponse.json({ status: row?.status ?? "pending_payment", kind: row?.kind ?? null });
  } catch {
    return NextResponse.json({ error: "Couldn't check the payment yet." }, { status: 502 });
  }
}
