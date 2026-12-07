import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";
import { fulfilPitchBatch } from "@/lib/promote/pitch-server";

export const dynamic = "force-dynamic";

// POST /api/pitch/confirm { sessionId } : called when the artist returns from paying.
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { sessionId } = await req.json().catch(() => ({}));
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  const session = await stripe.checkout.sessions.retrieve(sessionId).catch(() => null);
  if (!session || session.client_reference_id !== user.id || session.metadata?.type !== "pitch_batch") return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(await fulfilPitchBatch(session));
}
