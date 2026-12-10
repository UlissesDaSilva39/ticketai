// Server-only: who is looking (for Follow buttons and sign-up prompts). Never cached.
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function viewer() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  return { userId: user?.id ?? null, signedIn: !!user };
}

export async function followingSet(userId: string | null, ids: string[]): Promise<Set<string>> {
  if (!userId || !ids.length) return new Set();
  const { data } = await createAdminClient().from("follows").select("target_id").eq("follower_id", userId).eq("target_type", "user").in("target_id", ids);
  return new Set((data ?? []).map((r) => r.target_id as string));
}
