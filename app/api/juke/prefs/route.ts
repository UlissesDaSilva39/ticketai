import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { JUKE_GENRES, MOODS } from "@/lib/juke/core";

export const dynamic = "force-dynamic";

// PUT /api/juke/prefs { genres, moods } : the genres and moods I like.
export async function PUT(req: NextRequest) {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const genres = [...new Set((Array.isArray(b.genres) ? b.genres : []).filter((g: unknown) => JUKE_GENRES.some((x) => x.id === g)))].slice(0, 12);
  const moods = [...new Set((Array.isArray(b.moods) ? b.moods : []).filter((m: unknown) => MOODS.some((x) => x.id === m)))].slice(0, 6);
  const { error } = await createAdminClient().from("juke_prefs").upsert({ user_id: user.id, genres, moods, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: "JUKE isn't switched on yet." }, { status: 503 });
  return NextResponse.json({ ok: true, genres, moods });
}
