import { NextRequest, NextResponse } from "next/server";
import { me } from "../_auth";
import { rateLimit } from "@/lib/rate-limit";
import { captions, factsFor } from "@/lib/create/server";
import { DAILY_CAPTIONS, isTemplate } from "@/lib/create/core";

export const dynamic = "force-dynamic";

// POST /api/create/captions { template, kind, id, partId?, looking?, style? } : a caption for each place.
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (!isTemplate(b.template) || typeof b.kind !== "string" || typeof b.id !== "string") return NextResponse.json({ error: "Pick a moment and the music." }, { status: 400 });
  const style = ["shorter", "hype", "another"].includes(b.style) ? b.style : "default";
  // AI captions are limited per day; after that, plain captions still work.
  const ai = rateLimit(`create-captions:${user.id}`, DAILY_CAPTIONS, 24 * 60 * 60 * 1000).ok;
  const f = await factsFor(user.id, { template: b.template, kind: b.kind, id: b.id, partId: typeof b.partId === "string" ? b.partId : null, looking: typeof b.looking === "string" ? b.looking.slice(0, 80) : null });
  if (!f) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { plainCaptions } = await import("@/lib/create/core");
  if (!ai) return NextResponse.json({ captions: plainCaptions(f), ai: false, limited: true });
  return NextResponse.json(await captions(f, style));
}
