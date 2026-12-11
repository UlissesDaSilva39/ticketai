// Server-only: does a GRID profile have a real login account behind it?
// Bookings, quotes and orders link to login accounts, so a profile without one
// (a test or imported profile, or a deleted account) can't send or receive them.
import { createAdminClient } from "@/lib/supabase/admin";

const NOT_FOUND = /not.?found|user_not_found|no user/i;

/** True when the account exists and isn't deleted. If the check itself fails, it never blocks (returns true). */
export async function hasLogin(userId: string): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().auth.admin.getUserById(userId);
    if (error) return !((error as { status?: number }).status === 404 || NOT_FOUND.test(error.message ?? ""));
    const u = data?.user as { id?: string; deleted_at?: string | null } | null | undefined;
    return !!u?.id && !u.deleted_at;
  } catch {
    return true;
  }
}

/** A member's display name for messages ("Maya Okafor", never an email). */
export async function nameOf(userId: string): Promise<string> {
  const { data } = await createAdminClient().from("profiles").select("full_name, username").eq("id", userId).maybeSingle();
  const full = data?.full_name && !String(data.full_name).includes("@") ? String(data.full_name) : null;
  return full || (data?.username as string) || "This member";
}

/** The clear reason shown when the other person has no active account. */
export const inactiveAccount = (name: string, what: string) => `${name}'s account isn't active yet, so they can't receive ${what}. Try another member, or ask them to log in to GRID first.`;
export const OWN_ACCOUNT_INACTIVE = "Your account isn't fully set up. Log out, log back in, then try again.";
