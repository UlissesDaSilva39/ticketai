import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { isReviewerKind } from "@/lib/promote/pitch";
import { REVIEWER_GENRES } from "@/lib/submissions/catalog";
import { listReviewers } from "@/lib/promote/pitch-server";

export const dynamic = "force-dynamic";

// GET /api/pitch/reviewers?kind=&genre=&sort=best|price|reach : reviewers taking pitches, with real stats.
export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const sp = req.nextUrl.searchParams;
  const kind = isReviewerKind(sp.get("kind")) ? sp.get("kind")! : undefined;
  const genre = REVIEWER_GENRES.includes(sp.get("genre") ?? "") ? sp.get("genre")! : undefined;
  const sort = ["best", "price", "reach"].includes(sp.get("sort") ?? "") ? sp.get("sort")! : "best";
  return NextResponse.json(await listReviewers({ kind, genre, sort, viewerId: user?.id ?? null }));
}
