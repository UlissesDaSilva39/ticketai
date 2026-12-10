import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { previewUrl } from "@/lib/compose/library-server";
import { UUID, signedInUser } from "@/lib/compose/library-routes";

export const dynamic = "force-dynamic";

// GET /api/compose/library/:lid/preview : a 10-minute private listening link (members only).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ lid: string }> }) {
  const { lid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(lid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`compose-preview:${u.id}`, 120, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many plays. Try again later." }, { status: 429 });
  const url = await previewUrl(lid, u.id);
  return url ? NextResponse.json({ url }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
