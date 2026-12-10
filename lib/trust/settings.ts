// Server-only: read and save a member's notification settings (service key).
import { createAdminClient } from "@/lib/supabase/admin";
import { allows, resolvePrefs, type Channel, type NotificationPrefs } from "./categories";

export type NotificationSettings = { prefs: NotificationPrefs; emailBackup: boolean; saved: boolean };

export async function getNotificationSettings(userId: string): Promise<NotificationSettings> {
  const admin = createAdminClient();
  const [{ data: row }, { data: old }] = await Promise.all([
    admin.from("notification_settings").select("prefs, email_backup").eq("user_id", userId).maybeSingle(),
    admin.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  const saved = !!row && !!row.prefs && Object.keys(row.prefs as object).length > 0;
  return { prefs: resolvePrefs(row?.prefs, old), emailBackup: row ? row.email_backup !== false : true, saved };
}

export async function saveNotificationSettings(userId: string, prefs: NotificationPrefs, emailBackup: boolean) {
  const clean = resolvePrefs(prefs);
  const { error } = await createAdminClient()
    .from("notification_settings")
    .upsert({ user_id: userId, prefs: clean, email_backup: emailBackup, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  return clean;
}

/** May this member be sent a notification of this type on this channel? Fails open on read errors. */
export async function wantsNotification(userId: string, type: string, channel: Channel) {
  try {
    return allows((await getNotificationSettings(userId)).prefs, type, channel);
  } catch {
    return true;
  }
}
