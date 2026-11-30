import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// POST /api/services/<id>/view: counts a view (once per visitor per listing per hour).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false });
  if (rateLimit(`service-view:${clientIp(req.headers)}:${id}`, 1, 60 * 60 * 1000).ok) {
    await createAdminClient().rpc("grid_service_view", { p_id: id });
  }
  return NextResponse.json({ ok: true });
}
