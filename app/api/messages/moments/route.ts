import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { momentsFor } from "@/lib/messages/moments-server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/messages/moments[?userId=] : things worth celebrating from people you know (or one person).
export async function GET(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!rateLimit(`moments:${user.id}`, 60, 60_000).ok) return NextResponse.json({ moments: [] }, { status: 429 });
  const only = new URL(req.url).searchParams.get("userId");
  if (only && !UUID.test(only)) return NextResponse.json({ moments: [] });
  const moments = await momentsFor(user.id, only ?? undefined).catch((e) => { console.error("[moments]", e instanceof Error ? e.message : e); return []; });
  return NextResponse.json({ moments }, { headers: { "cache-control": "no-store" } });
}
