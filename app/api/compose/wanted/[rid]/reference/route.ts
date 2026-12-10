import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { referenceUrl } from "@/lib/compose/library-server";
import { UUID, signedInUser } from "@/lib/compose/library-routes";

export const dynamic = "force-dynamic";

// GET /api/compose/wanted/:rid/reference : a 10-minute link to hear the track the part is for.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ rid: string }> }) {
  const { rid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(rid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`compose-ref:${u.id}`, 120, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many plays. Try again later." }, { status: 429 });
  const url = await referenceUrl(u.id, rid);
  return url ? NextResponse.json({ url }) : NextResponse.json({ error: "No audio in this track yet." }, { status: 404 });
}
