import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { checkRequest } from "@/lib/compose/library-core";
import { listWanted, myTracks, startRequest } from "@/lib/compose/library-server";
import { UUID, fail, originOf, signedInUser } from "@/lib/compose/library-routes";

export const dynamic = "force-dynamic";

// GET /api/compose/wanted[?mine=1] : open requests (or your own), plus your tracks for posting one.
export async function GET(req: NextRequest) {
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  const mine = new URL(req.url).searchParams.get("mine") === "1";
  const [list, tracks] = await Promise.all([listWanted(u.id, { mine }), myTracks(u.id)]);
  return NextResponse.json({ ...list, tracks });
}

// POST /api/compose/wanted { songId, part, title, details?, fee, split } : post a request; the fee is paid now and held by GRID.
export async function POST(req: NextRequest) {
  const u = await signedInUser();
  if (u instanceof NextResponse) return u;
  if (!rateLimit(`compose-wanted:${u.id}`, 10, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  if (!UUID.test(String(b.songId ?? ""))) return NextResponse.json({ error: "Choose the track it's for." }, { status: 400 });
  const r = checkRequest(b);
  if (typeof r === "string") return NextResponse.json({ error: r }, { status: 400 });
  try { return NextResponse.json({ url: await startRequest(u, String(b.songId), r, originOf(req)) }); } catch (e) { return fail(e, "compose/wanted"); }
}
