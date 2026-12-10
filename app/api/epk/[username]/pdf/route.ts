import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { loadEpk } from "@/lib/epk/server";
import { epkPdf } from "@/lib/epk/pdf";

export const runtime = "nodejs";

// GET /api/epk/:username/pdf : a designed press kit PDF with prices, gigs and a QR code back to the EPK (same visibility as the public EPK).
export async function GET(req: NextRequest, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(username)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`epk-pdf:${clientIp(req.headers)}`, 30, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const e = await loadEpk(username, user?.id ?? null);
  if (!e) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const origin = new URL(req.url).origin;

  const pdf = await epkPdf(e, origin);
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${e.username}-press-kit.pdf"`, "Cache-Control": "no-store" } });
}
