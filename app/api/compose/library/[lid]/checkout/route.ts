import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { startUse } from "@/lib/compose/library-server";
import { UUID, fail, originOf, signedInUser } from "@/lib/compose/library-routes";

export const dynamic = "force-dynamic";

// POST /api/compose/library/:lid/checkout { kind: "standard" | "exclusive", songId } : pay to use a part in your track.
export async function POST(req: NextRequest, { params }: { params: Promise<{ lid: string }> }) {
  const { lid } = await params;
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  if (!UUID.test(lid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!rateLimit(`compose-use:${u.id}`, 20, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const kind = b.kind === "exclusive" ? "exclusive" : "standard";
  if (!UUID.test(String(b.songId ?? ""))) return NextResponse.json({ error: "Choose the track to add it to." }, { status: 400 });
  try {
    return NextResponse.json({ url: await startUse(u, lid, kind, String(b.songId), originOf(req)) });
  } catch (e) { return fail(e, "compose/library/checkout"); }
}
