import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { feeSavings, heldPayments } from "@/lib/payments/hub";

export const dynamic = "force-dynamic";

// GET /api/payments/overview: payments held right now (both sides) and Premium fee savings.
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const [held, savings] = await Promise.all([heldPayments(user.id), feeSavings(user.id).catch(() => null)]);
  return NextResponse.json({ held, savings }, { headers: { "cache-control": "no-store" } });
}
