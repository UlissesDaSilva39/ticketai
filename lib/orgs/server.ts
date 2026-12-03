// Server-only: loading an organisation with the viewer's role, and logging team changes.
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Role } from "./core";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function currentUser() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  return user;
}

export type Org = { id: string; name: string; slug: string; kind: string; city: string | null; created_at: string };

/** The organisation (by id or slug) and the viewer's active role, or null if they're not an active member. */
export async function orgFor(idOrSlug: string, userId: string): Promise<{ org: Org; role: Role } | null> {
  const admin = createAdminClient();
  const col = UUID.test(idOrSlug) ? "id" : "slug";
  if (col === "slug" && !/^[a-z0-9-]{3,40}$/.test(idOrSlug)) return null;
  const { data: org } = await admin.from("orgs").select("id, name, slug, kind, city, created_at").eq(col, idOrSlug).maybeSingle();
  if (!org) return null;
  const { data: m } = await admin.from("org_members").select("role, status").eq("org_id", org.id).eq("user_id", userId).maybeSingle();
  if (!m || m.status !== "active") return null;
  return { org: org as Org, role: m.role as Role };
}

export async function logOrg(orgId: string, actorId: string, action: string, subjectId: string | null = null, details: Record<string, unknown> = {}) {
  const { error } = await createAdminClient().from("org_activity").insert({ org_id: orgId, actor_id: actorId, action, subject_id: subjectId, details });
  if (error) console.error("[org activity]", error.message);
}

/** Active owners' best plan decides the seat limit. */
export async function ownerIds(orgId: string) {
  const { data } = await createAdminClient().from("org_members").select("user_id").eq("org_id", orgId).eq("role", "owner").eq("status", "active");
  return (data ?? []).map((r) => r.user_id as string);
}
