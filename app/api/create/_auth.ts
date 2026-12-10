import { createServerSupabase } from "@/lib/supabase/server";

export async function me() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
