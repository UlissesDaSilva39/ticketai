import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { checkNewChatAllowance } from "@/lib/chat-limits";

export const dynamic = "force-dynamic";

// GET /api/messages/allowance: how many new chats the member has started this week, and their limit.
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const a = await checkNewChatAllowance(user.id).catch(() => null);
  if (!a) return NextResponse.json({ allowance: null }, { headers: { "cache-control": "no-store" } });
  return NextResponse.json({ allowance: { used: a.used, limit: Number.isFinite(a.limit) ? a.limit : null, tier: a.tier } }, { headers: { "cache-control": "no-store" } });
}
