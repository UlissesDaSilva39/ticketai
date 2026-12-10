import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { libraryFilters } from "@/lib/compose/library-core";
import { libraryEarnings, listLibrary, myTracks } from "@/lib/compose/library-server";

export const dynamic = "force-dynamic";

// GET /api/compose/library?part=&q=&genre=&bpmMin=&bpmMax=&sort= : open parts, plus (signed in) your tracks and earnings.
export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const f = libraryFilters(Object.fromEntries(new URL(req.url).searchParams));
  const [lib, tracks, earnings] = await Promise.all([
    listLibrary(f, user?.id ?? null),
    user ? myTracks(user.id) : Promise.resolve([]),
    user ? libraryEarnings(user.id).catch(() => null) : Promise.resolve(null),
  ]);
  return NextResponse.json({ ...lib, filters: f, tracks, earnings, signedIn: !!user });
}
