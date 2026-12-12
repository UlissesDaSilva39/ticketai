import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { paymentsData } from "@/lib/settings/server";

export const dynamic = "force-dynamic";

// GET /api/settings/payments : your coins, saved card (brand and last 4 only), purchases and receipts.
export async function GET() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  return NextResponse.json(await paymentsData(user.id), { headers: { "cache-control": "no-store" } });
}
