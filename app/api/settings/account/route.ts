import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { accountData } from "@/lib/settings/server";

export const dynamic = "force-dynamic";

// GET /api/settings/account : your profile summary, login details and connections (only for you).
export async function GET() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  return NextResponse.json(await accountData(user), { headers: { "cache-control": "no-store" } });
}
