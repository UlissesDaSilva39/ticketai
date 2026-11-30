import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createServerSupabase } from "@/lib/supabase/server";
import { markServicePaid } from "@/lib/services/orders";

export const dynamic = "force-dynamic";

// POST /api/services/orders/confirm { sessionId }: back from Stripe, record the payment now.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { sessionId } = await req.json().catch(() => ({}));
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) return NextResponse.json({ error: "Bad session" }, { status: 400 });
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id !== user.id || session.metadata?.type !== "service_order") return NextResponse.json({ error: "Not your payment" }, { status: 403 });
  const o = await markServicePaid(session);
  return NextResponse.json({ status: o?.status ?? "pending_payment" });
}
