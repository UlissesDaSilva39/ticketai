// Server-only: Admin Center data — spending rules, limits, approvals, overview numbers.
import { createAdminClient } from "@/lib/supabase/admin";
import { can, type Role } from "./core";
import { DEFAULT_SETTINGS, budgetUse, limitFor, monthStart, type OrgSettings } from "./spend";

export type SpendRow = {
  id: string; org_id: string; requester_id: string | null; kind: string; title: string; amount_pence: number; needed_by: string | null;
  note: string | null; status: string; auto_approved: boolean; decided_by: string | null; decided_at: string | null; decision_note: string | null; created_at: string;
};
export const SPEND_COLS = "id, org_id, requester_id, kind, title, amount_pence, needed_by, note, status, auto_approved, decided_by, decided_at, decision_note, created_at";

export async function settingsFor(orgId: string): Promise<OrgSettings> {
  const { data } = await createAdminClient().from("org_settings").select("monthly_budget_pence, default_limit_pence, ads_need_approval").eq("org_id", orgId).maybeSingle();
  if (!data) return { ...DEFAULT_SETTINGS };
  return {
    monthly_budget_pence: (data.monthly_budget_pence as number | null) ?? null,
    default_limit_pence: Number(data.default_limit_pence ?? 0),
    ads_need_approval: data.ads_need_approval !== false,
  };
}

/** Each member's effective limit (null = no limit). Owners and admins never need to ask. */
export async function limitsFor(orgId: string, s: OrgSettings) {
  const { data } = await createAdminClient().from("org_member_limits").select("user_id, limit_pence").eq("org_id", orgId);
  const rows = new Map((data ?? []).map((r) => [r.user_id as string, (r.limit_pence as number | null) ?? null]));
  return (userId: string, role: Role) => (can(role, "manage_team") ? null : limitFor(rows.get(userId), rows.has(userId), s));
}

/** Approved spend this month (decided this month, or auto-approved this month). */
export async function monthSpend(orgId: string) {
  const since = monthStart().toISOString();
  const { data } = await createAdminClient().from("org_spend_requests").select("amount_pence, decided_at, created_at").eq("org_id", orgId).eq("status", "approved").gte("created_at", new Date(Date.parse(since) - 62 * 864e5).toISOString()).limit(5000);
  return (data ?? []) as { amount_pence: number; decided_at: string | null; created_at: string }[];
}

/** Admins and owners to tell about a new request (not the person asking). */
export async function deciders(orgId: string, except: string) {
  const { data } = await createAdminClient().from("org_members").select("user_id, role, status").eq("org_id", orgId).eq("status", "active");
  return (data ?? []).filter((m) => (m.role === "owner" || m.role === "admin") && m.user_id !== except).map((m) => m.user_id as string);
}

export async function names(ids: string[]) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return new Map<string, string>();
  const { data } = await createAdminClient().from("profiles").select("id, full_name, username").in("id", uniq);
  return new Map((data ?? []).map((p) => [p.id as string, (p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username ?? "Someone") as string]));
}

/** Everything the Admin Center overview shows, in one go. */
export async function overview(orgId: string, s: OrgSettings) {
  const admin = createAdminClient();
  const head = { count: "exact" as const, head: true };
  const [spend, waiting, members, invited, tasks, contacts] = await Promise.all([
    monthSpend(orgId),
    admin.from("org_spend_requests").select("id", head).eq("org_id", orgId).eq("status", "waiting"),
    admin.from("org_members").select("user_id", head).eq("org_id", orgId).eq("status", "active"),
    admin.from("org_members").select("user_id", head).eq("org_id", orgId).eq("status", "invited"),
    admin.from("org_tasks").select("id", head).eq("org_id", orgId).neq("status", "done"),
    admin.from("org_contacts").select("id", head).eq("org_id", orgId),
  ]);
  return {
    budget: budgetUse(spend, s.monthly_budget_pence),
    waiting: waiting.count ?? 0,
    members: members.count ?? 0,
    invited: invited.count ?? 0,
    openTasks: tasks.error ? null : tasks.count ?? 0,
    contacts: contacts.error ? null : contacts.count ?? 0,
  };
}
