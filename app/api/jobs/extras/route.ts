import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { displayName } from "@/lib/display";
import { sessionWhen } from "@/lib/live/sessions";

export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

/**
 * GET /api/jobs/extras: what the Jobs page shows beyond listings:
 * public "Looking for…" posts from the feed (last 30 days) and upcoming GRID Sessions
 * where artists can get heard (A&R listening sessions, or any with paid A&R slots).
 */
export async function GET() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createAdminClient();
  const hidden = new Set(await hiddenUserIds(user.id));
  const nowIso = new Date().toISOString();

  const [posts, sessions] = await Promise.all([
    quiet(admin.from("posts").select("id, author_id, body, looking_roles, looking_where, looking_when, looking_budget, audience, publish_at, created_at").eq("post_type", "looking_for").gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(40)),
    quiet(admin.from("live_streams").select("id, host_id, title, format, status, scheduled_for, slot_pence").not("format", "is", null).in("status", ["live", "scheduled"]).order("scheduled_for", { ascending: true }).limit(40)),
  ]);
  const wanted = posts.filter((p) => p.author_id !== user.id && !hidden.has(p.author_id as string) && (p.audience ?? "everyone") === "everyone" && (!p.publish_at || String(p.publish_at) <= nowIso)).slice(0, 4);
  const heard = sessions.filter((s) => s.host_id !== user.id && !hidden.has(s.host_id as string) && (s.format === "anr" || (s.slot_pence as number | null))).slice(0, 2);

  const ids = [...new Set([...wanted.map((p) => p.author_id), ...heard.map((s) => s.host_id)] as string[])];
  const people = new Map<string, Row>();
  if (ids.length) for (const p of await quiet(admin.from("profiles").select("id, full_name, username, avatar_url").in("id", ids))) people.set(p.id as string, p);

  return NextResponse.json({
    wanted: wanted.map((p) => {
      const a = people.get(p.author_id as string);
      const roles = Array.isArray(p.looking_roles) ? (p.looking_roles as string[]) : [];
      return {
        id: p.id, authorId: p.author_id, name: displayName(a), username: (a?.username as string) ?? null, avatar: (a?.avatar_url as string) ?? null,
        roles, text: String(p.body ?? "").slice(0, 140),
        details: [p.looking_where, p.looking_when, p.looking_budget].filter(Boolean).join(" · "),
        at: p.created_at,
      };
    }),
    sessions: heard.map((s) => ({
      id: s.id, title: s.title, host: displayName(people.get(s.host_id as string)), live: s.status === "live",
      when: s.status === "live" ? "Live now" : sessionWhen(s.scheduled_for as string | null) ?? "Coming up",
      slotPence: (s.slot_pence as number | null) ?? null, anr: s.format === "anr",
    })),
  }, { headers: { "cache-control": "no-store" } });
}
