import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";
import { fulfilFeature } from "@/lib/opportunities/feature";

export const dynamic = "force-dynamic";

// POST /api/opportunities/feature-confirm { sessionId } : called when the poster comes back from Stripe (the webhook does the same).
export async function POST(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { sessionId } = await req.json().catch(() => ({}));
  if (typeof sessionId !== "string" || !/^cs_[A-Za-z0-9_]{6,250}$/.test(sessionId)) return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  const session = await stripe.checkout.sessions.retrieve(sessionId).catch(() => null);
  if (!session || session.client_reference_id !== user.id || session.metadata?.type !== "opportunity_feature") return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ paid: await fulfilFeature(session) });
}
