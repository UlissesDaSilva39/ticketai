// Server-only: permanent record of admin actions (who, what, when).
// Never throws: a logging problem must not stop the admin's action.
import { createAdminClient } from "@/lib/supabase/admin";

export async function audit(adminId: string, action: string, target?: { type?: string; id?: string | null }, details: Record<string, unknown> = {}) {
  try {
    const clean = JSON.parse(JSON.stringify(details, (_k, v) => (typeof v === "string" ? v.slice(0, 500) : v)));
    const { error } = await createAdminClient().from("admin_audit_log").insert({
      admin_id: adminId,
      action: action.slice(0, 80),
      target_type: target?.type?.slice(0, 40) ?? null,
      target_id: target?.id ? String(target.id).slice(0, 80) : null,
      details: clean,
    });
    if (error) console.error("[audit]", error.message);
  } catch (e) {
    console.error("[audit]", e);
  }
}
