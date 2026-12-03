import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { unsubToken } from "@/lib/gear/notify";

export const dynamic = "force-dynamic";

// GET /api/marketplace/alerts/unsubscribe?id=&t=: one-click "stop these alerts" from an email.
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const ok = /^[0-9a-f-]{36}$/i.test(id) && t.length === 32 && timingSafeEqual(Buffer.from(t), Buffer.from(unsubToken(id)));
  if (ok) await createAdminClient().from("marketplace_saved_searches").update({ active: false }).eq("id", id);
  return new NextResponse(ok ? "You won't get this GRID alert any more." : "This link isn't valid.", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8" } });
}
