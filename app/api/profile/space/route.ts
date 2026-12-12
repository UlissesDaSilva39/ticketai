import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { THEMES, cleanStatus, cleanTop8, isUuid } from "@/lib/profile/space-core";

// PATCH /api/profile/space { theme?, status?, songPostId?, top8?, wallOn? } : the member's own "My space".
export async function PATCH(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!rateLimit(`space:${user.id}`, 40, 60 * 60 * 1000).ok) return NextResponse.json({ error: "Try again later." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const row: Record<string, unknown> = { user_id: user.id, updated_at: new Date().toISOString() };

  if ("theme" in b) {
    if (!THEMES.some((t) => t.id === b.theme)) return NextResponse.json({ error: "Pick one of the themes." }, { status: 400 });
    row.theme = b.theme;
  }
  if ("status" in b) { const s = cleanStatus(b.status); if (!s.ok) return NextResponse.json({ error: s.error }, { status: 400 }); row.status = s.value; }
  if ("songPostId" in b) {
    if (b.songPostId === null || b.songPostId === "") row.song_post_id = null;
    else {
      if (!isUuid(b.songPostId)) return NextResponse.json({ error: "Pick one of your tracks." }, { status: 400 });
      const { data: p } = await admin.from("posts").select("id, audio_url").eq("id", b.songPostId).eq("author_id", user.id).maybeSingle();
      if (!p?.audio_url) return NextResponse.json({ error: "Pick one of your own tracks." }, { status: 400 });
      row.song_post_id = b.songPostId;
    }
  }
  if ("top8" in b) {
    const ids = cleanTop8(b.top8, user.id);
    if (ids.length) {
      const { data: found } = await admin.from("profiles").select("id").in("id", ids);
      const ok = new Set((found ?? []).map((f) => String(f.id).toLowerCase()));
      row.top8 = ids.filter((i) => ok.has(i));
    } else row.top8 = [];
  }
  if ("wallOn" in b) row.wall_on = b.wallOn !== false;

  const { data: cur } = await admin.from("profile_space").select("user_id").eq("user_id", user.id).maybeSingle();
  // New rows get every column (so nothing depends on database defaults).
  const full = cur ? row : { theme: "grid", status: null, song_post_id: null, top8: [], wall_on: true, ...row };
  const { error } = await admin.from("profile_space").upsert(full, { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: "Your space is being set up. Try again soon." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
