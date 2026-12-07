"use server";

import { createServerSupabase } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { refreshPublicUser } from "@/lib/cache/public-pages";
import { redirect } from "next/navigation";
import { cleanOpenTo } from "@/lib/open-to";
import { cleanMusicRoles } from "@/lib/music-roles";

const MAX_LEN = {
  full_name: 80,
  username: 30,
  bio: 500,
  city: 80,
  genre: 60,
  website: 200,
  instagram: 80,
  twitter: 80,
  spotify: 200,
  youtube: 200,
  soundcloud: 200,
  avatar_url: 500,
  cover_image: 500,
  headline: 120,
} as const;

type Field = keyof typeof MAX_LEN;

export async function updateProfile(formData: FormData) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in" };

  const patch: Record<string, unknown> = {};

  for (const [key, max] of Object.entries(MAX_LEN) as [Field, number][]) {
    const raw = formData.get(key);
    if (raw === null) continue;
    const value = String(raw).trim();
    if (value.length > max) return { error: key + " is too long (max " + max + ")" };
    patch[key] = value === "" ? null : value;
  }

  // "Open to…" badges (checkboxes). The marker field tells us the section was on the form.
  if (formData.get("open_to_present") !== null) {
    patch.open_to = cleanOpenTo(formData.getAll("open_to"));
  }

  // Roles (Artist, Producer, Songwriter…). Same marker pattern as "Open to".
  if (formData.get("music_roles_present") !== null) {
    patch.music_roles = cleanMusicRoles(formData.getAll("music_roles"));
  }

  const isPublicRaw = formData.get("is_public");
  if (isPublicRaw !== null) patch.is_public = String(isPublicRaw) === "true";

  if (typeof patch.username === "string" && patch.username.length > 0) {
    if (!/^[a-z0-9_.-]+$/i.test(patch.username)) {
      return { error: "Username may only contain letters, numbers, dot, dash, underscore" };
    }
    const { data: clash } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", patch.username)
      .neq("id", user.id)
      .maybeSingle();
    if (clash) return { error: "Username already taken" };
  }

  if (Object.keys(patch).length === 0) return { error: "Nothing to update" };

  // The username before this edit, so its shared public copy can be dropped too.
  const { data: before } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  let { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  // Before the music_roles column exists, save everything else.
  if (error && "music_roles" in patch && /music_roles/.test(error.message)) {
    delete patch.music_roles;
    ({ error } = Object.keys(patch).length ? await supabase.from("profiles").update(patch).eq("id", user.id) : { error: null });
  }
  if (error) return { error: error.message };

  revalidatePath("/profile");
  revalidatePath("/profile/edit");
  // Visitors see the change straight away on /u/<username> and /epk/<username>.
  refreshPublicUser((before as { username?: string } | null)?.username, typeof patch.username === "string" ? patch.username : null);
  return { ok: true };
}
