import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { isWriterRole } from "@/lib/writers/core";
import { displayName } from "@/lib/display";

export const dynamic = "force-dynamic";
type Row = Record<string, unknown>;

// GET /api/writers/find?role=&genre=&q= : writers open to co-writes (public profiles, not blocked),
// with their latest public track to listen to.
export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const role = sp.get("role"); const genre = (sp.get("genre") ?? "").trim().toLowerCase().slice(0, 30); const q = (sp.get("q") ?? "").trim().toLowerCase().slice(0, 40);
  const limit = Math.min(30, Math.max(1, Number(sp.get("limit") ?? 24) || 24));
  const admin = createAdminClient();
  let query = admin.from("writer_profiles").select("*").eq("open_to_cowrite", true).neq("user_id", user.id).order("updated_at", { ascending: false }).limit(200);
  if (role && isWriterRole(role)) query = query.contains("roles", [role]);
  const { data: rows, error } = await query;
  if (error) return NextResponse.json({ ready: false, writers: [] });
  const hidden = new Set(await hiddenUserIds(user.id));
  const ids = (rows ?? []).map((r) => r.user_id as string).filter((x) => !hidden.has(x));
  if (!ids.length) return NextResponse.json({ ready: true, writers: [] });
  const [{ data: profiles }, { data: tracks }] = await Promise.all([
    admin.from("profiles").select("id, full_name, username, avatar_url, city, is_public").in("id", ids),
    admin.from("posts").select("id, author_id, audio_url, audio_title, audience, publish_at, created_at").in("author_id", ids).not("audio_url", "is", null).order("created_at", { ascending: false }).limit(300),
  ]);
  const nowIso = new Date().toISOString();
  const trackOf = (uid: string) => { const t = (tracks ?? []).find((x: Row) => x.author_id === uid && (x.audience ?? "everyone") === "everyone" && (!x.publish_at || String(x.publish_at) <= nowIso) && /^(https:\/\/|\/)/.test(String(x.audio_url))); return t ? { title: String(t.audio_title ?? "").trim() || "Latest track", audio: t.audio_url as string } : null; };
  const out = (rows ?? []).map((r) => {
    const p = (profiles ?? []).find((x) => x.id === r.user_id);
    if (!p || p.is_public === false || hidden.has(r.user_id as string)) return null;
    return { id: r.user_id as string, name: displayName(p), username: p.username as string | null, avatar: p.avatar_url as string | null, city: p.city as string | null, roles: r.roles as string[], genres: r.genres as string[], bio: r.bio as string | null, hireRate: r.hire_rate as string | null, track: trackOf(r.user_id as string) };
  }).filter((w): w is NonNullable<typeof w> => !!w)
    .filter((w) => !genre || w.genres.some((g) => g.toLowerCase().includes(genre)))
    .filter((w) => !q || w.name.toLowerCase().includes(q) || (w.username ?? "").toLowerCase().includes(q) || (w.bio ?? "").toLowerCase().includes(q))
    .slice(0, limit);
  return NextResponse.json({ ready: true, writers: out }, { headers: { "cache-control": "no-store" } });
}
