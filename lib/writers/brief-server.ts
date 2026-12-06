// Server-only: loading a brief for its poster or for a writer.
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID } from "@/lib/privacy/blocks";

export async function loadBrief(bid: string) {
  if (!UUID.test(bid)) return null;
  const { data } = await createAdminClient().from("writer_briefs").select("*").eq("id", bid).maybeSingle();
  return data ?? null;
}

/** Songs this member can pitch: they're a writer on it and everyone has signed its split sheet. */
export async function pitchableSongs(userId: string) {
  const admin = createAdminClient();
  const [{ data: owned }, { data: joined }] = await Promise.all([
    admin.from("writer_songs").select("id, title, stage").eq("owner_id", userId).eq("archived", false).limit(100),
    admin.from("writer_song_members").select("song_id").eq("user_id", userId).eq("status", "active").limit(200),
  ]);
  const joinedIds = (joined ?? []).map((j) => j.song_id as string);
  const { data: joinedSongs } = joinedIds.length ? await admin.from("writer_songs").select("id, title, stage").in("id", joinedIds).eq("archived", false) : { data: [] };
  const songs = [...(owned ?? []), ...(joinedSongs ?? [])];
  if (!songs.length) return [];
  const ids = songs.map((s) => s.id as string);
  const [{ data: sheets }, { data: demos }, { data: listings }] = await Promise.all([
    admin.from("writer_split_sheets").select("song_id, status").in("song_id", ids).eq("status", "signed"),
    admin.from("writer_song_demos").select("id, song_id, title, created_at").in("song_id", ids).order("created_at", { ascending: false }),
    admin.from("writer_song_listings").select("song_id, listing_id").in("song_id", ids),
  ]);
  return songs.filter((s) => (sheets ?? []).some((x) => x.song_id === s.id)).map((s) => ({
    id: s.id as string, title: s.title as string,
    demos: (demos ?? []).filter((d) => d.song_id === s.id).map((d) => ({ id: d.id as string, title: d.title as string })),
    listingId: ((listings ?? []).find((l) => l.song_id === s.id)?.listing_id as string) ?? null,
  }));
}
