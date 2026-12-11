// Reposts and the Home "Promoted on GRID" strip: pure helpers (no database), unit-tested.

export const REPOST_COMMENT_MAX = 500;
export const REPOST_WINDOW_DAYS = 7;
export const PROMOTED_SLOTS = 3;

/** The optional "your thoughts" text on a repost: trimmed, at most 500 characters, null when empty. */
export function cleanRepostComment(v: unknown): { comment: string | null } | { error: string } {
  if (v == null) return { comment: null };
  if (typeof v !== "string") return { error: "Your comment must be text." };
  const s = v.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!s) return { comment: null };
  if (s.length > REPOST_COMMENT_MAX) return { error: `Keep your comment under ${REPOST_COMMENT_MAX} characters.` };
  return { comment: s };
}

export type RepostedBy = { id: string; name: string; username: string | null; comment: string | null; at: string };
type Dated = { id: string; created_at: string; boosted?: boolean; reposted_by?: RepostedBy | null };

/**
 * Adds reposts from people you follow to the first page of the feed.
 * A reposted post sits where the repost happened in time (newest first), below promoted posts.
 * If the post is already on the page it isn't repeated: it moves up and shows who reposted it.
 */
export function mergeReposts<T extends Dated>(list: T[], reposts: { post: T; by: RepostedBy }[], max = 5): T[] {
  const out = [...list];
  for (const r of [...reposts].sort((a, b) => b.by.at.localeCompare(a.by.at)).slice(0, max)) {
    const at = out.findIndex((p) => p.id === r.post.id);
    let post = r.post;
    if (at >= 0) {
      // Already on the page: promoted posts and ones with a newer repost stay as they are;
      // otherwise the post moves up to when it was reposted.
      if (out[at].boosted || out[at].reposted_by) continue;
      [post] = out.splice(at, 1);
    }
    let i = out.findIndex((p) => !p.boosted && sortTime(p) < r.by.at);
    if (i < 0) i = out.length;
    out.splice(i, 0, { ...post, reposted_by: r.by });
  }
  return out;
}
const sortTime = (p: Dated) => p.reposted_by?.at ?? p.created_at;

/** Small, stable number from a string (so the same viewer sees the same order for an hour). */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Fair rotation for the Promoted strip: when more posts are boosted than there are slots,
 * each viewer gets a different mix that changes every hour, so every paid boost gets its share.
 */
export function rotatePromoted(ids: string[], seed: string, slots = PROMOTED_SLOTS): string[] {
  const uniq = [...new Set(ids)];
  if (uniq.length <= slots) return uniq;
  return uniq
    .map((id) => ({ id, k: hash(`${seed}|${id}`) }))
    .sort((a, b) => a.k - b.k)
    .slice(0, slots)
    .map((x) => x.id);
}

/** "18 hours left", "40 minutes left", "2 days left" or "Ending now". */
export function timeLeft(endsAt: string, now = Date.now()): string {
  const ms = Date.parse(endsAt) - now;
  if (!(ms > 60_000)) return "Ending now";
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"} left`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} hour${h === 1 ? "" : "s"} left`;
  const d = Math.floor(h / 24);
  return `${d} days left`;
}

/** Text for the "X reposted" line: "You reposted" for your own reposts. */
export function repostLine(by: { id: string; name: string }, viewerId: string | null) {
  return by.id === viewerId ? "You reposted" : `${by.name} reposted`;
}
