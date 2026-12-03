// Server-only helpers for "Block an account". The database also enforces
// blocks (see migration 20261217000000_blocks.sql); these helpers keep pages
// and lists from showing blocked people.
import { createAdminClient } from "@/lib/supabase/admin";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Everyone hidden from this member: people they blocked and people who blocked them. */
export async function hiddenUserIds(userId: string | null | undefined): Promise<string[]> {
  if (!userId) return [];
  const { data, error } = await createAdminClient()
    .from("user_blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`)
    .limit(5000);
  if (error) return []; // table not created yet: nothing is hidden
  return [...new Set((data ?? []).map((r) => (r.blocker_id === userId ? r.blocked_id : r.blocker_id) as string))];
}

/** Who blocked whom between two members (null when neither did). */
export async function blockBetween(me: string, other: string): Promise<"i_blocked" | "blocked_me" | null> {
  if (!UUID.test(me) || !UUID.test(other)) return null;
  const { data, error } = await createAdminClient()
    .from("user_blocks")
    .select("blocker_id")
    .or(`and(blocker_id.eq.${me},blocked_id.eq.${other}),and(blocker_id.eq.${other},blocked_id.eq.${me})`)
    .limit(2);
  if (error || !data?.length) return null;
  return data.some((r) => r.blocker_id === me) ? "i_blocked" : "blocked_me";
}

/** PostgREST "not in" list for a set of ids, e.g. "(a,b)". Ids are checked first. */
export const notInList = (ids: string[]) => `(${ids.filter((x) => UUID.test(x)).join(",")})`;

/** The database refuses writes between blocked people with "GRID_BLOCKED". */
export const isBlockedError = (e: { message?: string } | null | undefined) => !!e?.message?.includes("GRID_BLOCKED");
export const BLOCKED_TEXT = "You can't do this: one of you has blocked the other.";
