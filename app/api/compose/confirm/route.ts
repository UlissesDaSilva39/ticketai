import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { fulfilRequest, fulfilUse } from "@/lib/compose/library-server";
import { signedInUser } from "@/lib/compose/library-routes";

export const dynamic = "force-dynamic";

// POST /api/compose/confirm { sessionId } : called when a member comes back from Stripe (the webhook does the same).
export async function POST(req: NextRequest) {
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  const { sessionId } = await req.json().catch(() => ({}));
  if (typeof sessionId !== "string" || !/^cs_[A-Za-z0-9_]{6,250}$/.test(sessionId)) return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  const session = await stripe.checkout.sessions.retrieve(sessionId).catch(() => null);
  if (!session || session.client_reference_id !== u.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (session.metadata?.type === "compose_part_use") return NextResponse.json(await fulfilUse(session));
  if (session.metadata?.type === "compose_request") return NextResponse.json({ paid: await fulfilRequest(session) || session.payment_status === "paid" });
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}
