import { createAdminClient } from "@/lib/supabase/admin";
import { allows, resolvePrefs } from "@/lib/trust/categories";

type NotifyInput = {
  userId: string;
  type: string;
  title: string;
  body?: string | null;
  href?: string | null;
};

export async function notifyServer({ userId, type, title, body, href }: NotifyInput) {
  const supabase = createAdminClient();

  // New per-category settings (in app / email) win once the member has saved them.
  const { data: settings } = await supabase.from("notification_settings").select("prefs").eq("user_id", userId).maybeSingle();
  const hasNew = !!settings?.prefs && Object.keys(settings.prefs as object).length > 0;

  if (hasNew) {
    if (!allows(resolvePrefs(settings!.prefs), type, "app")) return true;
  } else {
    const { data: prefs } = await supabase
      .from("notification_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (prefs) {
      const allowed = (prefs as Record<string, unknown>)[type];
      if (allowed === false) return true;
    }
  }

  const { error } = await supabase.from("notifications").insert({
    user_id: userId,
    type: type,
    title: title,
    body: body ?? null,
    href: href ?? null,
  });

  if (error) {
    console.error("[notifyServer] insert failed:", error.message);
    return false;
  }
  return true;
}
