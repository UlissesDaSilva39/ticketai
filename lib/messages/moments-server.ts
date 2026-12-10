// Server-only: "Celebrate your people": recent moments from people a member knows on GRID.
// Only public things (published tracks, upcoming published gigs, active licence listings) and
// birthdays members chose to share with people they know (a chat, or following each other).
import { createAdminClient } from "@/lib/supabase/admin";
import { displayName } from "@/lib/display";
import { hiddenUserIds } from "@/lib/privacy/blocks";
import { birthdaySoon, pickMoments, reason, type Moment } from "./celebrate";

type Row = Record<string, unknown>;
const quiet = async (q: PromiseLike<{ data: Row[] | null; error: unknown }>) => { const r = await q; return r.error ? [] : r.data ?? []; };
const WEEK = 7 * 864e5;

/** People this member knows: conversation partners and people they follow (mutual follows count as "know"). */
async function circle(viewerId: string) {
  const admin = createAdminClient();
  const [convs, follows] = await Promise.all([
    quiet(admin.from("conversations").select("participant_a, participant_b, last_message_at").or(`participant_a.eq.${viewerId},participant_b.eq.${viewerId}`).order("last_message_at", { ascending: false }).limit(60)),
    quiet(admin.from("follows").select("target_id").eq("follower_id", viewerId).eq("target_type", "user").limit(150)),
  ]);
  const chatted = new Set(convs.map((c) => (c.participant_a === viewerId ? c.participant_b : c.participant_a) as string).filter(Boolean));
  const followed = follows.map((f) => f.target_id as string);
  const followsBack = followed.length ? new Set((await quiet(admin.from("follows").select("follower_id").eq("target_id", viewerId).eq("target_type", "user").in("follower_id", followed))).map((f) => f.follower_id as string)) : new Set<string>();
  const known = new Set([...chatted, ...followed.filter((id) => followsBack.has(id))]);
  return { all: [...new Set([...chatted, ...followed])].filter((id) => id !== viewerId), known };
}

/** Moments worth celebrating (one per person), optionally for one person only. */
export async function momentsFor(viewerId: string, onlyUserId?: string): Promise<Moment[]> {
  const admin = createAdminClient();
  const [{ all, known }, hidden] = await Promise.all([circle(viewerId), hiddenUserIds(viewerId)]);
  let ids = all.filter((id) => !hidden.includes(id));
  if (onlyUserId) ids = ids.includes(onlyUserId) ? [onlyUserId] : [];
  if (!ids.length) return [];
  const now = new Date();
  const since = new Date(now.getTime() - WEEK).toISOString();
  const soon = new Date(now.getTime() + WEEK).toISOString();
  const [tracks, gigs, licences, bdays, ppl, sent] = await Promise.all([
    quiet(admin.from("posts").select("id, author_id, audio_title, created_at, audience, publish_at").in("author_id", ids).not("audio_url", "is", null).gte("created_at", since).order("created_at", { ascending: false }).limit(60)),
    quiet(admin.from("events").select("id, organizer_id, title, start_date, status").in("organizer_id", ids).eq("status", "published").gte("start_date", now.toISOString()).lte("start_date", soon).limit(40)),
    quiet(admin.from("licence_listings").select("id, owner_id, track_title, created_at, status").in("owner_id", ids).eq("status", "active").gte("created_at", since).limit(40)),
    quiet(admin.from("profile_birthdays").select("user_id, month, day, visible").in("user_id", ids.filter((id) => known.has(id))).eq("visible", true)),
    quiet(admin.from("profiles").select("id, full_name, username, avatar_url, is_public").in("id", ids)),
    // Celebrations this member already sent this week, so the same moment isn't suggested twice.
    quiet(admin.from("messages").select("body").eq("sender_id", viewerId).ilike("body", "%/celebrate/%").gte("created_at", since).limit(200)),
  ]);
  const done = new Set(sent.map((m) => String(m.body).match(/\/celebrate\/[a-z]+\/[a-z]+\/([0-9a-f-]{36})/i)?.[1]?.toLowerCase()).filter(Boolean) as string[]);
  const person = new Map(ppl.map((p) => [p.id as string, p]));
  const base = (uid: string) => { const p = person.get(uid); return p ? { userId: uid, name: displayName(p), username: (p.username as string) ?? null, avatar: (p.avatar_url as string) ?? null } : null; };
  const out: Moment[] = [];
  const add = (uid: string, m: Omit<Moment, "userId" | "name" | "username" | "avatar" | "label">) => {
    const b = base(uid);
    if (!b || done.has(m.refId.toLowerCase())) return;
    out.push({ ...b, ...m, label: reason(m.kind, m.when, now) });
  };
  for (const t of tracks) {
    const live = (t.audience ?? "everyone") === "everyone" && (!t.publish_at || String(t.publish_at) <= now.toISOString());
    if (live) add(t.author_id as string, { kind: "track", refId: t.id as string, title: (t.audio_title as string) || null, when: t.created_at as string });
  }
  for (const g of gigs) add(g.organizer_id as string, { kind: "gig", refId: g.id as string, title: (g.title as string) || null, when: g.start_date as string });
  for (const l of licences) add(l.owner_id as string, { kind: "licence", refId: l.id as string, title: (l.track_title as string) || null, when: l.created_at as string });
  for (const b of bdays) {
    const on = birthdaySoon(Number(b.month), Number(b.day), now);
    if (on) add(b.user_id as string, { kind: "birthday", refId: b.user_id as string, title: null, when: on });
  }
  // A birthday is "done" once celebrated this week; the id is the person's id.
  return pickMoments(out, onlyUserId ? 1 : 12);
}

export async function getBirthday(userId: string) {
  const { data, error } = await createAdminClient().from("profile_birthdays").select("month, day, visible").eq("user_id", userId).maybeSingle();
  if (error) return { ready: false, birthday: null };
  return { ready: true, birthday: data ? { month: Number(data.month), day: Number(data.day), visible: !!data.visible } : null };
}

export async function setBirthday(userId: string, b: { month: number; day: number; visible: boolean } | null) {
  const admin = createAdminClient();
  if (!b) { await admin.from("profile_birthdays").delete().eq("user_id", userId); return; }
  const { error } = await admin.from("profile_birthdays").upsert({ user_id: userId, month: b.month, day: b.day, visible: b.visible, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
}
