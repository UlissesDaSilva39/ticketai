import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { fulfilContestSession } from "@/lib/remix/contests";
import { signedIn } from "@/lib/remix/route-helpers";

export const dynamic = "force-dynamic";

// POST /api/remix/contests/confirm { sessionId } : called when the host returns from paying the prize.
export async function POST(req: NextRequest) {
  const u = await signedIn();
  if (u instanceof NextResponse) return u;
  const { sessionId } = await req.json().catch(() => ({}));
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  const session = await stripe.checkout.sessions.retrieve(sessionId).catch(() => null);
  if (!session || session.client_reference_id !== u.id || session.metadata?.type !== "remix_contest") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const r = await fulfilContestSession(session);
  return NextResponse.json({ live: r.live, contestId: r.contestId });
}
