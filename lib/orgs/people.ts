// Server-only: the organisation's active team, for "assigned to" / "looked after by" pickers and names.
import { createAdminClient } from "@/lib/supabase/admin";

export type TeamPerson = { id: string; name: string };
export async function activeTeam(orgId: string): Promise<TeamPerson[]> {
  const admin = createAdminClient();
  const { data: rows } = await admin.from("org_members").select("user_id").eq("org_id", orgId).eq("status", "active");
  const ids = (rows ?? []).map((r) => r.user_id as string);
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] };
  return (people ?? []).map((p) => ({ id: p.id as string, name: (p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) as string })).sort((a, b) => a.name.localeCompare(b.name));
}
