import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { loadReels, moreFromCreator } from "@/lib/reels/server";
import { isReelTab } from "@/lib/reels/core";

export const dynamic = "force-dynamic";

// GET /api/reels?tab=foryou|following|shop&offset=0&r=<reel to open first>
// GET /api/reels?more=<creator id>&except=<reel id>  -> the creator's other reels
// Watching is public; liking, following, tipping and buying need an account.
export async function GET(req: Request) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  const url = new URL(req.url);
  const uuid = /^[0-9a-f-]{36}$/i;
  const more = url.searchParams.get("more");
  if (more) {
    if (!uuid.test(more)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
    return NextResponse.json({ reels: await moreFromCreator(more, user?.id ?? null, url.searchParams.get("except") ?? "") }, { headers: { "cache-control": "no-store" } });
  }
  const tab = url.searchParams.get("tab") ?? "foryou";
  if (!isReelTab(tab)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const offset = parseInt(url.searchParams.get("offset") || "0", 10) || 0;
  const r = url.searchParams.get("r");
  const page = await loadReels({ viewer: user?.id ?? null, tab, offset, start: r && uuid.test(r) ? r : null });
  return NextResponse.json({ ...page, viewerId: user?.id ?? null }, { headers: { "cache-control": "no-store" } });
}
