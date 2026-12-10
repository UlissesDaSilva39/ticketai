import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { hubData, refundRemoved } from "@/lib/promote/results";

export const dynamic = "force-dynamic";

// GET /api/promote/hub : the Boost page (reach, suggestions, what can be boosted, running and finished boosts with results).
export async function GET() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  // Vercel runs the daily job once a day: also settle removed items whenever someone opens Boost.
  await refundRemoved(new Date(), 20).catch(() => 0);
  return NextResponse.json(await hubData(user.id));
}
