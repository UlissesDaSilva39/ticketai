// Server-only: load a member's "My space" (theme, status, profile song, Top 8, Wall).
import { createAdminClient } from "@/lib/supabase/admin";
import { displayName } from "@/lib/display";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { cleanTop8, themeOf, type ThemeId } from "./space-core";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

export type Person = { id: string; name: string; username: string | null; avatar: string | null };
export type WallPost = { id: string; body: string; createdAt: string; author: Person; mine: boolean };
export type Space = {
  theme: ThemeId; status: string | null; wallOn: boolean;
  song: { id: string; title: string; audio: string } | null;
  top8: Person[];
  wall: WallPost[];
  /** Owner only: what they can pick from in "Customise my space". */
  options: null | { songs: { id: string; title: string }[]; people: Person[] };
};

const person = (r: Row): Person => ({ id: r.id as string, name: displayName(r as { full_name?: string; username?: string }), username: (r.username as string) ?? null, avatar: (r.avatar_url as string) ?? null });

export async function loadSpace(ownerId: string, viewerId: string | null, isOwner: boolean): Promise<Space> {
  const admin = createAdminClient();
  const [rows, hidden] = await Promise.all([
    quiet(admin.from("profile_space").select("*").eq("user_id", ownerId).limit(1)),
    hiddenUserIds(viewerId).catch(() => [] as string[]),
  ]);
  const s = rows[0] ?? {};
  const wallOn = s.wall_on !== false;
  const ids = cleanTop8(s.top8, ownerId);

  const [song, people, wall, songs, follows] = await Promise.all([
    s.song_post_id ? quiet(admin.from("posts").select("id, audio_url, audio_title, author_id").eq("id", s.song_post_id as string).eq("author_id", ownerId).limit(1)) : Promise.resolve([] as Row[]),
    ids.length ? quiet(admin.from("profiles").select("id, full_name, username, avatar_url, is_public").in("id", ids)) : Promise.resolve([] as Row[]),
    wallOn || isOwner ? quiet(admin.from("profile_wall").select("id, author_id, body, created_at, removed_at").eq("owner_id", ownerId).is("removed_at", null).order("created_at", { ascending: false }).limit(30)) : Promise.resolve([] as Row[]),
    isOwner ? quiet(admin.from("posts").select("id, audio_title, audio_url, created_at").eq("author_id", ownerId).not("audio_url", "is", null).order("created_at", { ascending: false }).limit(20)) : Promise.resolve([] as Row[]),
    isOwner ? quiet(admin.from("follows").select("target_id").eq("follower_id", ownerId).eq("target_type", "user").limit(200)) : Promise.resolve([] as Row[]),
  ]);

  const authorIds = [...new Set(wall.map((w) => w.author_id as string))].filter((a) => !hidden.includes(a));
  const followIds = [...new Set(follows.map((f) => f.target_id as string))].filter((f) => f !== ownerId && !hidden.includes(f));
  const [authors, followed] = await Promise.all([
    authorIds.length ? quiet(admin.from("profiles").select("id, full_name, username, avatar_url").in("id", authorIds)) : Promise.resolve([] as Row[]),
    followIds.length ? quiet(admin.from("profiles").select("id, full_name, username, avatar_url").in("id", followIds)) : Promise.resolve([] as Row[]),
  ]);

  const top8 = ids.map((id) => people.find((p) => p.id === id)).filter((p): p is Row => !!p && p.is_public !== false && !hidden.includes(p.id as string)).map(person);
  const posts: WallPost[] = wall.filter((w) => !w.removed_at && authorIds.includes(w.author_id as string)).flatMap((w) => {
    const a = authors.find((r) => r.id === w.author_id);
    return a ? [{ id: w.id as string, body: w.body as string, createdAt: w.created_at as string, author: person(a), mine: w.author_id === viewerId }] : [];
  }).slice(0, 20);
  const sg = song[0];
  return {
    theme: themeOf(s.theme).id, status: (s.status as string) || null, wallOn,
    song: sg?.audio_url ? { id: sg.id as string, title: (sg.audio_title as string) || "Untitled track", audio: sg.audio_url as string } : null,
    top8, wall: posts,
    options: isOwner ? {
      songs: songs.map((p) => ({ id: p.id as string, title: (p.audio_title as string) || "Untitled track" })),
      // People they follow, then anyone already in their Top 8 who they no longer follow.
      people: [...followed.map(person), ...top8.filter((t) => !followIds.includes(t.id))].sort((a, b) => a.name.localeCompare(b.name)),
    } : null,
  };
}
