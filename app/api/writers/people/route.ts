import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { displayName } from "@/lib/display";

export const dynamic = "force-dynamic";

// GET /api/writers/people?q= : find GRID members to invite to a song (public profiles, not blocked).
export async function GET(req: Request) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").replace(/[%_,()*\\]/g, " ").trim().slice(0, 40);
  if (q.length < 2) return NextResponse.json({ people: [] });
  const hidden = new Set(await hiddenUserIds(user.id));
  const { data } = await createAdminClient().from("profiles").select("id, full_name, username, avatar_url, role, city").eq("is_public", true).not("username", "is", null).neq("id", user.id).or(`full_name.ilike.%${q}%,username.ilike.%${q}%`).limit(12);
  return NextResponse.json({ people: (data ?? []).filter((p) => !hidden.has(p.id)).slice(0, 8).map((p) => ({ id: p.id, name: displayName(p), username: p.username, avatar: p.avatar_url, sub: [p.role, p.city].filter(Boolean).join(" · ") })) });
}
