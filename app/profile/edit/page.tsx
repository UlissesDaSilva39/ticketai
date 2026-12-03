import { redirect } from "next/navigation";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import EditProfileForm from "@/components/profile/EditProfileForm";

export const dynamic = "force-dynamic";

export default async function EditProfilePage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, full_name, avatar_url, cover_image, bio, city, genre, role, website, instagram, twitter, spotify, youtube, soundcloud, is_public, headline, open_to")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    await supabase.from("profiles").insert({ id: user.id, is_public: true });
    redirect("/profile/edit");
  }

  // Roles live in their own column (added by a later migration): load them separately so the page works before it runs.
  const { data: rolesRow } = await supabase.from("profiles").select("music_roles").eq("id", user.id).maybeSingle();
  const music_roles = ((rolesRow as { music_roles?: string[] } | null)?.music_roles ?? []) as string[];

  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-2xl px-6 py-10">
        <Link href="/profile" className="text-sm text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white mb-4 inline-block">
          &larr; Back to profile
        </Link>
        <h1
          className="text-3xl font-bold uppercase mb-6"
          style={{ fontFamily: "var(--font-antonio)" }}
        >
          Edit profile
        </h1>
        <EditProfileForm profile={{ ...profile, music_roles }} />
      </div>
    </div>
  );
}

