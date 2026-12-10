import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { toReview } from "@/lib/reviews/server";

export const dynamic = "force-dynamic";

// GET /api/reviews/todo -> completed orders I haven't reviewed yet (buying and selling)
export async function GET() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  return NextResponse.json({ items: await toReview(user.id) }, { headers: { "cache-control": "no-store" } });
}
