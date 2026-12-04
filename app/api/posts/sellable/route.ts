import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { mySellables } from "@/lib/posts/shop-server";

export const dynamic = "force-dynamic";

// GET /api/posts/sellable : what the signed-in member can put in a "Sell" post.
export async function GET() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  return NextResponse.json({ items: await mySellables(user.id) }, { headers: { "cache-control": "no-store" } });
}
