// Server-only: GRID Compose Room data. Membership is always checked by the caller (roomGuard).
import { createAdminClient } from "@/lib/supabase/admin";
import { DEMO_BUCKET, people } from "@/lib/writers/server";
import { MAX_PARTS } from "./core";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };

/** Which of these songs are compose tracks (empty until the Compose Room SQL has been run). */
export async function composeIds(songIds: string[]): Promise<Set<string>> {
  if (!songIds.length) return new Set();
  return new Set((await quiet(createAdminClient().from("compose_tracks").select("song_id").in("song_id", songIds))).map((r) => r.song_id as string));
}
export async function isComposeTrack(songId: string) {
  return (await composeIds([songId])).has(songId);
}

/** Everything the Parts tab shows: settings, current parts (with private listening links), history and bar notes. */
const PART_COLS = "id, part, title, file_path, version, replaces_id, is_current, removed, uploader_id, created_at";
/** Parts with tempo/beats/key/genre/role; falls back to the basic columns until the part-details SQL is run. */
async function partsWithDetails(songId: string) {
  const admin = createAdminClient();
  const q = (cols: string) => admin.from("compose_parts").select(cols).eq("song_id", songId).order("created_at", { ascending: true }).limit(500);
  const full = await q(`${PART_COLS}, bpm, meter, song_key, genre, role`);
  if (!full.error) return (full.data ?? []) as unknown as Record<string, unknown>[];
  return quiet(q(PART_COLS) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: unknown }>);
}

export async function trackDetail(songId: string) {
  const admin = createAdminClient();
  const [tRes, parts, notes] = await Promise.all([
    admin.from("compose_tracks").select("meter, parts_wanted").eq("song_id", songId).maybeSingle(),
    partsWithDetails(songId),
    quiet(admin.from("writer_song_notes").select("id, author_id, body, bar, beat, part_id, created_at").eq("song_id", songId).not("bar", "is", null).order("bar").order("beat").limit(300)),
  ]);
  if (tRes.error) return null;
  const live = parts.filter((p) => p.is_current && !p.removed).slice(0, MAX_PARTS);
  const signed = live.length ? await admin.storage.from(DEMO_BUCKET).createSignedUrls(live.map((p) => p.file_path as string), 60 * 60) : { data: [] as { signedUrl: string | null }[] };
  const ppl = await people([...parts.map((p) => p.uploader_id as string), ...notes.map((n) => n.author_id as string)].filter(Boolean));
  const who = (id: unknown) => (id ? ppl.get(id as string) ?? null : null);
  return {
    meter: Number(tRes.data?.meter) || 4,
    partsWanted: (tRes.data?.parts_wanted as string[]) ?? [],
    parts: live.map((p, i) => ({
      id: p.id as string, part: p.part as string, title: p.title as string, version: Number(p.version) || 1, at: p.created_at as string,
      by: who(p.uploader_id), url: signed.data?.[i]?.signedUrl ?? null,
      bpm: Number(p.bpm) || null, meter: Number(p.meter) || null, key: (p.song_key as string) || null, genre: (p.genre as string) || null, role: (p.role as string) || null,
    })),
    history: parts.slice().reverse().slice(0, 30).map((p) => ({ id: p.id as string, part: p.part as string, title: p.title as string, version: Number(p.version) || 1, at: p.created_at as string, by: who(p.uploader_id)?.name ?? null, removed: !!p.removed, replaced: !!p.replaces_id })),
    notes: notes.map((n) => ({ id: n.id as string, bar: Number(n.bar), beat: Number(n.beat) || 1, partId: (n.part_id as string) ?? null, body: n.body as string, at: n.created_at as string, author: who(n.author_id) })),
  };
}
