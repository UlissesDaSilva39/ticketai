import { createAdminClient } from "@/lib/supabase/admin";
import { sessionFormatLabel, sessionWhen } from "./sessions";

/** What a feed post shows for the GRID Session it announces. */
export type SessionCard = { id: string; title: string; format: string; formatLabel: string; status: "scheduled" | "live" | "ended"; when: string | null; going: number; mine: boolean; isHost: boolean };

/**
 * Session cards for the feed posts on this page (post id -> card). Read with the server key
 * but only public fields. Before the Sessions SQL runs this quietly returns nothing.
 */
export async function sessionCards(postIds: string[], viewerId: string | null): Promise<Map<string, SessionCard>> {
  const out = new Map<string, SessionCard>();
  if (!postIds.length) return out;
  const admin = createAdminClient();
  const { data: links, error } = await admin.from("posts").select("id, live_id").in("id", postIds).not("live_id", "is", null);
  if (error || !links?.length) return out;
  const liveIds = [...new Set(links.map((l) => l.live_id as string))];
  const [{ data: rooms }, { data: rsvps }] = await Promise.all([
    admin.from("live_streams").select("id, host_id, title, format, status, scheduled_for").in("id", liveIds),
    admin.from("live_rsvps").select("stream_id, user_id").in("stream_id", liveIds).limit(20000),
  ]);
  const going = new Map<string, number>();
  const mine = new Set<string>();
  for (const r of rsvps ?? []) {
    going.set(r.stream_id, (going.get(r.stream_id) ?? 0) + 1);
    if (viewerId && r.user_id === viewerId) mine.add(r.stream_id);
  }
  const byId = new Map((rooms ?? []).map((r) => [r.id as string, r]));
  for (const l of links) {
    const r = byId.get(l.live_id as string);
    if (!r || !r.format) continue;
    out.set(l.id as string, {
      id: r.id,
      title: r.title,
      format: r.format,
      formatLabel: sessionFormatLabel(r.format) ?? "Session",
      status: r.status,
      when: r.status === "scheduled" ? sessionWhen(r.scheduled_for) : null,
      going: going.get(r.id) ?? 0,
      mine: mine.has(r.id),
      isHost: viewerId === r.host_id,
    });
  }
  return out;
}
