import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { recordEvents, viewerKey, type BoostEvent } from "@/lib/promote/results";

export const dynamic = "force-dynamic";

// POST /api/promote/event { events: [{ kind, id, type: "view" | "click" }] }
// A boosted item was seen on screen or clicked. Counted once per viewer per day; owners don't count.
export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "0.0.0.0";
  if (!rateLimit(`boost-event:${ip}`, 240, 60 * 60 * 1000).ok) return NextResponse.json({ ok: false }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const events: BoostEvent[] = Array.isArray(body?.events) ? body.events : [];
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const n = await recordEvents(events, viewerKey(user?.id ?? null, ip, req.headers.get("user-agent") ?? ""), user?.id ?? null).catch(() => 0);
  return NextResponse.json({ ok: true, counted: n });
}
