import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { topSuggestion } from "@/lib/promote/results";

export const dynamic = "force-dynamic";

// GET /api/promote/suggest : the single best thing to boost now (Home and Network cards). null when nothing fits.
export async function GET() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ suggestion: null });
  return NextResponse.json({ suggestion: await topSuggestion(user.id).catch(() => null) });
}
